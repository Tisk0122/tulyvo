import { LoaderCircle, UploadCloud, X, type LucideIcon } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { formatBytes } from '../lib/format';
import { Button } from './ui';

interface FileDropzoneProps {
  file: File | null;
  onFile: (file: File) => void;
  onClear: () => void;
  onError: (message: string) => void;
  validate: (file: File) => string | null;
  accept: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  hint: string;
  previewUrl?: string | null;
  busy?: boolean;
  busyLabel?: string;
}

export function FileDropzone({
  file,
  onFile,
  onClear,
  onError,
  validate,
  accept,
  icon: Icon,
  title,
  subtitle,
  hint,
  previewUrl,
  busy = false,
  busyLabel = '読み込んでいます…',
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);

  const openPicker = () => {
    if (busy) return;
    inputRef.current?.click();
  };

  const acceptFile = (candidate: File | undefined) => {
    if (!candidate) return;
    const issue = validate(candidate);
    if (issue) {
      onError(issue);
      return;
    }
    onFile(candidate);
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (busy) return;
    dragDepth.current += 1;
    if (event.dataTransfer.types.includes('Files')) setDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (busy) return;
    acceptFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div
      className={`file-drop ${file ? 'has-file' : ''} ${dragging ? 'is-dragging' : ''}`.trim()}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="file-input"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          acceptFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {file ? (
        <div className="file-card">
          {previewUrl ? (
            <img src={previewUrl} alt="" className="file-thumb" />
          ) : (
            <span className="file-thumb file-thumb--icon" aria-hidden="true">
              <Icon size={22} />
            </span>
          )}
          <div className="file-info">
            <p className="file-name">{file.name}</p>
            <p className="file-meta">
              {file.type || 'ファイル'}・{formatBytes(file.size)}
            </p>
            {file.size > 10 * 1024 * 1024 ? (
              <p className="file-warn">10MBを超える大きなファイルです。処理に時間がかかる場合があります。</p>
            ) : null}
            {busy ? (
              <span className="file-busy">
                <LoaderCircle className="spin" size={13} aria-hidden="true" />
                {busyLabel}
              </span>
            ) : null}
          </div>
          <div className="file-actions">
            <Button size="sm" variant="secondary" onClick={openPicker} disabled={busy}>
              変更
            </Button>
            <Button size="sm" variant="ghost" onClick={onClear} disabled={busy} aria-label="選択したファイルを外す" title="ファイルを外す">
              <X size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : (
        <button type="button" className="dropzone-trigger" onClick={openPicker}>
          <span className="dropzone-icon" aria-hidden="true">
            <Icon size={24} />
          </span>
          <span className="dropzone-title">{title}</span>
          <span className="dropzone-subtitle">{subtitle}</span>
          <span className="dropzone-hint">{hint}</span>
        </button>
      )}

      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <UploadCloud size={26} />
          <span>ここにドロップして読み込む</span>
        </div>
      ) : null}
    </div>
  );
}
