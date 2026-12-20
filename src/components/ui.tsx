import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  LoaderCircle,
  Play,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { IS_MAC } from '../hooks/useHotkeys';
import { Kbd } from './Kbd';

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'ghost';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn btn--${variant} btn--${size} ${className}`.trim()}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* SegmentedControl                                                    */
/* ------------------------------------------------------------------ */

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div className={`segmented ${className}`.trim()} role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`segmented-item ${value === option.value ? 'is-active' : ''}`.trim()}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SwitchRow                                                           */
/* ------------------------------------------------------------------ */

interface SwitchRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({ label, description, checked, onChange, disabled = false }: SwitchRowProps) {
  return (
    <div className={`switch-row ${disabled ? 'is-disabled' : ''}`.trim()}>
      <div className="switch-copy">
        <span className="switch-label">{label}</span>
        {description ? <span className="switch-desc">{description}</span> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={`switch ${checked ? 'is-on' : ''}`.trim()}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SelectField                                                         */
/* ------------------------------------------------------------------ */

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hideLabel?: boolean;
  children: ReactNode;
}

export function SelectField({ label, hideLabel = false, className = '', children, ...rest }: SelectFieldProps) {
  return (
    <label className={`select-field ${className}`.trim()}>
      {label ? <span className={hideLabel ? 'sr-only' : 'field-label'}>{label}</span> : null}
      <span className="select-wrap">
        <select className="select" {...rest}>
          {children}
        </select>
        <ChevronDown size={15} className="select-chevron" aria-hidden="true" />
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* RunBar                                                              */
/* ------------------------------------------------------------------ */

interface RunBarProps {
  onRun?: () => void;
  onReset: () => void;
  onCancel?: () => void;
  runLabel?: string;
  loading?: boolean;
  /** 入力に合わせて自動更新するツールでは true。実行ボタンの代わりに表示を出す */
  live?: boolean;
  disabled?: boolean;
}

export function RunBar({ onRun, onReset, onCancel, runLabel = '実行する', loading = false, live = false, disabled = false }: RunBarProps) {
  return (
    <div className="run-bar">
      <div className="run-bar-actions">
        {live ? (
          <span className="live-indicator">
            <span className="live-dot" aria-hidden="true" />
            入力に合わせて自動更新
          </span>
        ) : (
          <Button variant="primary" onClick={onRun} loading={loading} disabled={disabled || loading}>
            {loading ? null : <Play size={14} fill="currentColor" aria-hidden="true" />}
            {runLabel}
          </Button>
        )}
        {loading && onCancel ? (
          <Button variant="secondary" onClick={onCancel}>
            キャンセル
          </Button>
        ) : null}
        <Button variant="secondary" onClick={onReset} disabled={loading}>
          <RotateCcw size={15} aria-hidden="true" />
          リセット
        </Button>
      </div>
      {!live ? (
        <span className="run-hint" aria-hidden="true">
          <Kbd>{IS_MAC ? '⌘' : 'Ctrl'}</Kbd>
          <span>+</span>
          <Kbd>Enter</Kbd>
          <span>で実行</span>
        </span>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* OutputPanel                                                         */
/* ------------------------------------------------------------------ */

interface OutputPanelProps {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function OutputPanel({ title = '結果', actions, children, className = '' }: OutputPanelProps) {
  return (
    <section className={`output-panel ${className}`.trim()} aria-label={title}>
      <div className="output-head">
        <h2 className="output-title">{title}</h2>
        {actions ? <div className="output-actions">{actions}</div> : null}
      </div>
      <div className="output-body">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback: Placeholder / ErrorBanner / Spinner                       */
/* ------------------------------------------------------------------ */

interface PlaceholderProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  compact?: boolean;
}

export function Placeholder({ icon: Icon, title, description, compact = false }: PlaceholderProps) {
  return (
    <div className={`placeholder ${compact ? 'placeholder--compact' : ''}`.trim()}>
      <span className="placeholder-icon" aria-hidden="true">
        <Icon size={20} />
      </span>
      <p className="placeholder-title">{title}</p>
      {description ? <p className="placeholder-desc">{description}</p> : null}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="error-banner" role="alert">
      <AlertCircle size={17} aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

export function Spinner({ label = '処理中です' }: { label?: string }) {
  return (
    <span className="spinner" role="status">
      <LoaderCircle className="spin" size={18} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* CopyButton                                                          */
/* ------------------------------------------------------------------ */

interface CopyButtonProps {
  text: string;
  onCopy: (text: string, message?: string) => Promise<boolean>;
  label?: string;
  copiedLabel?: string;
  message?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  disabled?: boolean;
}

export function CopyButton({
  text,
  onCopy,
  label = 'コピー',
  copiedLabel = 'コピーしました',
  message,
  variant = 'secondary',
  size = 'sm',
  iconOnly = false,
  disabled = false,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const handleClick = async () => {
    const ok = await onCopy(text, message);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleClick}
      disabled={disabled}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={iconOnly ? 'copy-icon-btn' : undefined}
    >
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      {iconOnly ? null : <span>{copied ? copiedLabel : label}</span>}
    </Button>
  );
}
