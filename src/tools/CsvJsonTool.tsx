import { Download, Table2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  SelectField,
  SwitchRow,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import {
  CSV_DELIMITER_LABELS,
  csvToJson,
  detectDelimiter,
  jsonToCsv,
  type CsvDelimiter,
} from '../lib/csv';

type ConvertMode = 'csv2json' | 'json2csv';
type DelimiterOption = 'auto' | CsvDelimiter;

const MODE_OPTIONS: { value: ConvertMode; label: string }[] = [
  { value: 'csv2json', label: 'CSV → JSON' },
  { value: 'json2csv', label: 'JSON → CSV' },
];

const DELIMITER_OPTIONS: { value: DelimiterOption; label: string }[] = [
  { value: 'auto', label: '自動判定' },
  { value: ',', label: 'カンマ（,）' },
  { value: '\t', label: 'タブ' },
  { value: ';', label: 'セミコロン（;）' },
];

const MAX_TEXT_FILE_BYTES = 10 * 1024 * 1024;

function validateTextFile(file: File, mode: ConvertMode): string | null {
  if (file.size === 0) return 'ファイルが空です。別のファイルを選択してください。';
  if (file.size > MAX_TEXT_FILE_BYTES) return 'ファイルサイズが大きすぎます。10MB以下のファイルを選択してください。';
  const name = file.name.toLowerCase();
  const allowed = mode === 'csv2json' ? ['.csv', '.tsv', '.txt'] : ['.json', '.txt'];
  if (!allowed.some((extension) => name.endsWith(extension))) {
    return mode === 'csv2json'
      ? 'CSV・TSV・TXTファイルを選択してください。'
      : 'JSON・TXTファイルを選択してください。';
  }
  return null;
}

const PLACEHOLDERS: Record<ConvertMode, string> = {
  csv2json: 'name,role,note\n佐藤,デザイナー,UI担当\n鈴木,エンジニア,"React, TypeScript"',
  json2csv: '[\n  { "name": "佐藤", "role": "デザイナー" },\n  { "name": "鈴木", "role": "エンジニア" }\n]',
};

export default function CsvJsonTool() {
  const [mode, setMode] = useState<ConvertMode>('csv2json');
  const [input, setInput] = useState('');
  const [delimiterOption, setDelimiterOption] = useState<DelimiterOption>('auto');
  const [header, setHeader] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [resultMeta, setResultMeta] = useState('');
  const [error, setError] = useState<string | null>(null);
  const readRequestRef = useRef(0);
  const copy = useCopy();

  const clearResult = () => {
    setOutput(null);
    setResultMeta('');
    setError(null);
  };

  const run = () => {
    if (!input.trim()) {
      setError(mode === 'csv2json' ? '変換するCSVを入力してください。' : '変換するJSONを入力してください。');
      setOutput(null);
      setResultMeta('');
      return;
    }

    try {
      if (mode === 'csv2json') {
        const delimiter = delimiterOption === 'auto' ? detectDelimiter(input) : delimiterOption;
        const converted = csvToJson(input, { delimiter, header });
        setOutput(JSON.stringify(converted.data, null, 2));
        setResultMeta(
          `${converted.rows}行をJSONに変換しました（${converted.columns.length}列・区切り文字: ${CSV_DELIMITER_LABELS[delimiter]}${delimiterOption === 'auto' ? '・自動判定' : ''}）`,
        );
      } else {
        const delimiter: CsvDelimiter = delimiterOption === 'auto' ? ',' : delimiterOption;
        const converted = jsonToCsv(input, { delimiter, header });
        setOutput(converted.csv);
        setResultMeta(
          `${converted.rows}件のオブジェクトをCSVに変換しました（${converted.columns.length}列・区切り文字: ${CSV_DELIMITER_LABELS[delimiter]}）`,
        );
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '変換できませんでした。');
      setOutput(null);
      setResultMeta('');
    }
  };

  useRunHotkey(run, !reading);

  const changeMode = (next: ConvertMode) => {
    if (next === mode) return;
    // 読み込み中のファイルがあれば、古い結果を新しいモードへ書き込まない
    readRequestRef.current += 1;
    setReading(false);
    setMode(next);
    if (next === 'json2csv' && delimiterOption === 'auto') setDelimiterOption(',');
    setFile(null);
    // 入力形式が変わるため、前のモードで入力した内容は引き継がない
    setInput('');
    clearResult();
  };

  const handleFile = async (next: File) => {
    readRequestRef.current += 1;
    const requestId = readRequestRef.current;
    setFile(next);
    clearResult();
    setReading(true);
    try {
      const text = await next.text();
      if (readRequestRef.current !== requestId) return;
      setInput(text);
    } catch {
      if (readRequestRef.current !== requestId) return;
      setError('ファイルを読み込めませんでした。ファイルが破損していないか確認してください。');
      setFile(null);
    } finally {
      if (readRequestRef.current === requestId) setReading(false);
    }
  };

  const reset = () => {
    readRequestRef.current += 1;
    setMode('csv2json');
    setInput('');
    setDelimiterOption('auto');
    setHeader(true);
    setFile(null);
    setReading(false);
    setOutput(null);
    setResultMeta('');
    setError(null);
  };

  const handleDownload = () => {
    if (output === null) return;
    if (mode === 'csv2json') {
      downloadText(output, 'data.json', 'application/json;charset=utf-8');
    } else {
      downloadText(`\uFEFF${output}`, 'data.csv', 'text/csv;charset=utf-8');
    }
  };

  const isCsvToJson = mode === 'csv2json';
  const inputLabel = isCsvToJson ? 'CSV' : 'JSON';
  const outputLabel = isCsvToJson ? 'JSON' : 'CSV';

  return (
    <div className="tool-stack">
      <div className="field">
        <span className="field-label">変換の方向</span>
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={changeMode} ariaLabel="CSVとJSONの変換方向" />
      </div>

      <FileDropzone
        file={file}
        onFile={(next) => void handleFile(next)}
        onClear={() => setFile(null)}
        onError={(message) => {
          setOutput(null);
          setResultMeta('');
          setError(message);
        }}
        validate={(next) => validateTextFile(next, mode)}
        accept={isCsvToJson ? '.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain' : '.json,.txt,application/json,text/plain'}
        icon={Table2}
        title={isCsvToJson ? 'CSVファイルをドラッグ＆ドロップ' : 'JSONファイルをドラッグ＆ドロップ'}
        subtitle="またはクリックしてファイルを選択"
        hint={isCsvToJson ? 'CSV・TSV・TXT ／ 10MBまで ／ UTF-8' : 'JSON・TXT ／ 10MBまで ／ UTF-8'}
        busy={reading}
        busyLabel="ファイルを読み込んでいます…"
      />

      <div className="field">
        <div className="field-head">
          <label htmlFor="csv-json-input" className="field-label">
            {inputLabel}を入力
          </label>
          <span className="field-meta">ファイル選択または直接入力</span>
        </div>
        <textarea
          id="csv-json-input"
          className="textarea textarea--mono"
          rows={8}
          placeholder={PLACEHOLDERS[mode]}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            clearResult();
          }}
          spellCheck={false}
        />
      </div>

      <div className="options-grid">
        <SelectField
          label="区切り文字"
          value={delimiterOption}
          onChange={(event) => {
            setDelimiterOption(event.target.value as DelimiterOption);
            clearResult();
          }}
        >
          {DELIMITER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value} disabled={option.value === 'auto' && !isCsvToJson}>
              {option.label}
              {option.value === 'auto' && !isCsvToJson ? '（CSV入力のみ）' : ''}
            </option>
          ))}
        </SelectField>

        <div className="option-panel">
          <SwitchRow
            label={isCsvToJson ? '1行目を見出しとして使う' : 'ヘッダー行を出力する'}
            description={
              isCsvToJson
                ? 'オフにすると、列名を column1, column2 … としてJSONに変換します。'
                : 'オフにすると、データ行だけをCSVに出力します。'
            }
            checked={header}
            onChange={(checked) => {
              setHeader(checked);
              clearResult();
            }}
            disabled={reading}
          />
        </div>
      </div>

      <p className="field-hint">
        {isCsvToJson
          ? 'CSVの値はすべて文字列としてJSONに変換します。引用符内のカンマや改行、"" によるエスケープに対応しています。'
          : 'オブジェクトの配列、または1つのオブジェクトを変換できます。列はすべての行のキーをまとめたものになり、ネストされた値はJSON文字列として出力します。'}
      </p>

      <RunBar
        onRun={run}
        onReset={reset}
        runLabel={isCsvToJson ? 'JSONに変換する' : 'CSVに変換する'}
        loading={reading}
      />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title={`${outputLabel}出力`}
        actions={
          <>
            <CopyButton
              text={output ?? ''}
              onCopy={copy}
              label="コピー"
              message={isCsvToJson ? 'JSONをコピーしました' : 'CSVをコピーしました'}
              disabled={output === null}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={output === null}
              onClick={handleDownload}
            >
              <Download size={15} aria-hidden="true" />
              {isCsvToJson ? 'JSONを保存' : 'CSVを保存'}
            </button>
          </>
        }
      >
        {output !== null ? (
          <>
            <textarea
              readOnly
              className="textarea textarea--mono"
              rows={11}
              value={output}
              aria-label={`変換結果の${outputLabel}`}
            />
            <div className="result-meta">
              <span>{resultMeta}</span>
              {!isCsvToJson ? <span className="meta-muted">保存するCSVにはBOMを付加します</span> : null}
            </div>
          </>
        ) : (
          <Placeholder
            icon={Table2}
            title="ここに変換結果が表示されます"
            description={
              isCsvToJson
                ? 'CSVを入力するかファイルを選択し、「JSONに変換する」を押してください。'
                : 'JSONを入力するかファイルを選択し、「CSVに変換する」を押してください。'
            }
          />
        )}
      </OutputPanel>

      <p className="tool-note">
        ファイルの内容はサーバーに送信されず、ブラウザ内で読み込んで変換します。テキストの文字コードはUTF-8として扱います。
      </p>
    </div>
  );
}
