import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  LoaderCircle,
  Play,
  RotateCcw,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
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
/* ------------------------------------------------------------------ */
/* CustomSelect                                                        */
/* ------------------------------------------------------------------ */

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
  group?: string;
  color?: string;
}

interface CustomSelectProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: CustomSelectOption<T>[];
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function CustomSelect<T extends string>({
  value,
  onChange,
  options,
  placeholder = '選択してください',
  disabled = false,
  searchable = false,
  className = '',
  ariaLabel,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const filtered = searchable
    ? options.filter((option) => option.label.toLowerCase().includes(query.toLowerCase()))
    : options;


  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (open && searchable) searchRef.current?.focus();
  }, [open, searchable]);

  const selected = options.find((option) => option.value === value);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setHighlighted(Math.max(0, filtered.findIndex((option) => option.value === value)));
    }
  };

  const moveHighlight = (delta: number) => {
    setHighlighted((current) => {
      const next = current + delta;
      if (next < 0) return filtered.length - 1;
      if (next >= filtered.length) return 0;
      return next;
    });
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveHighlight(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveHighlight(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setHighlighted(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setHighlighted(Math.max(0, filtered.length - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = filtered[highlighted];
      if (option && !option.disabled) {
        onChange(option.value);
        setOpen(false);
        setQuery('');
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className={`custom-select ${className}`.trim()} ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="custom-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((current) => !current)}
        onKeyDown={handleKeyDown}
      >
        <span className="custom-select-value">{selected ? selected.label : placeholder}</span>
        <ChevronDown size={15} className={`custom-select-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />
      </button>
      {open ? (
        <div className="custom-select-menu" role="listbox" onKeyDown={handleMenuKeyDown} tabIndex={-1}>
          {searchable ? (
            <div className="custom-select-search">
              <input
                ref={searchRef}
                className="custom-select-search-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="検索"
                aria-label="選択肢を検索"
              />
            </div>
          ) : null}
          <div className="custom-select-options">
            {filtered.length === 0 ? (
              <div className="custom-select-empty">選択肢がありません</div>
            ) : (
              filtered.map((option, index) => {
                const showGroup = Boolean(option.group) && (index === 0 || filtered[index - 1]?.group !== option.group);
                return (
                  <Fragment key={option.value}>
                    {showGroup ? <div className="custom-select-group">{option.group}</div> : null}
                    <button
                      type="button"
                      role="option"
                      aria-selected={option.value === value}
                      disabled={option.disabled}
                      className={`custom-select-option ${option.value === value ? 'is-selected' : ''} ${index === highlighted ? 'is-highlighted' : ''}`.trim()}
                      onMouseEnter={() => setHighlighted(index)}
                      onClick={() => {
                        if (option.disabled) return;
                        onChange(option.value);
                        setOpen(false);
                        setQuery('');
                      }}
                    >
                      {option.color ? <span className="custom-select-color" style={{ background: option.color }} aria-hidden="true" /> : null}
                      <span className="custom-select-option-label">{option.label}</span>
                      {option.description ? <span className="custom-select-option-desc">{option.description}</span> : null}
                      {option.value === value ? <Check size={15} className="custom-select-check" aria-hidden="true" /> : null}
                    </button>
                  </Fragment>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
/* ------------------------------------------------------------------ */
/* Tooltip                                                             */
/* ------------------------------------------------------------------ */

interface TooltipProps {
  content: string;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
}

export function Tooltip({ content, children, side = 'top', delay = 300 }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const timerRef = useRef<number | null>(null);

  const show = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setOpen(true), delay);
  };

  const hide = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setOpen(false);
  };

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  return (
    <span className="tooltip-wrap" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      {children}
      {open ? <span className={`tooltip tooltip--${side}`} role="tooltip">{content}</span> : null}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog                                                              */
/* ------------------------------------------------------------------ */

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  closeOnOverlay?: boolean;
}

export function Dialog({ open, onClose, title, children, size = 'md', closeOnOverlay = true }: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = original;
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="dialog-overlay" onClick={() => closeOnOverlay && onClose()}>
      <div className={`dialog dialog--${size}`} role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        {title ? <h2 className="dialog-title">{title}</h2> : null}
        <div className="dialog-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* MultiSelect                                                         */
/* ------------------------------------------------------------------ */

interface MultiSelectProps<T extends string> {
  value: T[];
  onChange: (value: T[]) => void;
  options: CustomSelectOption<T>[];
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  className?: string;
}

export function MultiSelect<T extends string>({ value, onChange, options, placeholder = '選択してください', disabled = false, searchable = false, className = '' }: MultiSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = searchable
    ? options.filter((option) => option.label.toLowerCase().includes(query.toLowerCase()))
    : options;

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const toggle = (optionValue: T) => {
    if (value.includes(optionValue)) onChange(value.filter((item) => item !== optionValue));
    else onChange([...value, optionValue]);
  };

  return (
    <div className={`custom-select ${className}`.trim()} ref={containerRef}>
      <button type="button" className="custom-select-trigger" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} onClick={() => !disabled && setOpen((current) => !current)}>
        <span className="custom-select-value">
          {value.length === 0 ? placeholder : `${value.length}件選択`}
        </span>
        <ChevronDown size={15} className={`custom-select-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />
      </button>
      {open ? (
        <div className="custom-select-menu" role="listbox" aria-multiselectable="true">
          {searchable ? (
            <div className="custom-select-search">
              <input className="custom-select-search-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="検索" aria-label="選択肢を検索" />
            </div>
          ) : null}
          <div className="custom-select-options">
            {filtered.length === 0 ? (
              <div className="custom-select-empty">選択肢がありません</div>
            ) : (
              filtered.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={value.includes(option.value)}
                  disabled={option.disabled}
                  className={`custom-select-option ${value.includes(option.value) ? 'is-selected' : ''}`.trim()}
                  onClick={() => !option.disabled && toggle(option.value)}
                >
                  <span className="custom-select-option-label">{option.label}</span>
                  {value.includes(option.value) ? <Check size={15} className="custom-select-check" aria-hidden="true" /> : null}
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CustomCheckbox                                                      */
/* ------------------------------------------------------------------ */

interface CustomCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export function CustomCheckbox({ checked, onChange, label, disabled = false, className = '' }: CustomCheckboxProps) {
  return (
    <label className={`custom-checkbox ${disabled ? 'is-disabled' : ''} ${className}`.trim()}>
      <input type="checkbox" className="custom-checkbox-input" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span className="custom-checkbox-box" aria-hidden="true">
        {checked ? <Check size={13} /> : null}
      </span>
      {label ? <span className="custom-checkbox-label">{label}</span> : null}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* CustomRadio                                                         */
/* ------------------------------------------------------------------ */

interface CustomRadioProps {
  checked: boolean;
  onChange: () => void;
  label?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
}

export function CustomRadio({ checked, onChange, label, name, disabled = false, className = '' }: CustomRadioProps) {
  return (
    <label className={`custom-radio ${disabled ? 'is-disabled' : ''} ${className}`.trim()}>
      <input type="radio" className="custom-radio-input" name={name} checked={checked} disabled={disabled} onChange={onChange} />
      <span className="custom-radio-dot" aria-hidden="true" />
      {label ? <span className="custom-radio-label">{label}</span> : null}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Popover                                                             */
/* ------------------------------------------------------------------ */

interface PopoverProps {
  trigger: ReactNode;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

export function Popover({ trigger, children, open: controlledOpen, onOpenChange, side = 'bottom', className = '' }: PopoverProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`popover-wrap ${className}`.trim()} ref={containerRef}>
      <span onClick={() => setOpen(!open)}>{trigger}</span>
      {open ? <div className={`popover popover--${side}`}>{children}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* DropdownMenu                                                        */
/* ------------------------------------------------------------------ */

export interface DropdownMenuItem {
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect?: () => void;
}

interface DropdownMenuProps {
  trigger: ReactNode;
  items: DropdownMenuItem[];
  className?: string;
}

export function DropdownMenu({ trigger, items, className = '' }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className={`dropdown-menu-wrap ${className}`.trim()} ref={containerRef}>
      <span onClick={() => setOpen((current) => !current)}>{trigger}</span>
      {open ? (
        <div className="dropdown-menu" role="menu">
          {items.map((item, index) => (
            <button
              key={`${item.label}-${index}`}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className={`dropdown-menu-item ${item.danger ? 'is-danger' : ''}`.trim()}
              onClick={() => {
                if (item.disabled) return;
                item.onSelect?.();
                setOpen(false);
              }}
            >
              {item.icon ? <span className="dropdown-menu-icon" aria-hidden="true">{item.icon}</span> : null}
              <span className="dropdown-menu-label">{item.label}</span>
              {item.shortcut ? <span className="dropdown-menu-shortcut">{item.shortcut}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* TextInput                                                           */
/* ------------------------------------------------------------------ */

interface TextInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  success?: boolean;
  clearable?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  className?: string;
  spellCheck?: boolean;
  id?: string;
  autoComplete?: string;
  maxLength?: number;
  readOnly?: boolean;
}

export function TextInput({ value, onChange, placeholder, disabled = false, error, success = false, clearable = false, leftIcon, rightIcon, className = '', spellCheck, id, autoComplete, maxLength, readOnly }: TextInputProps) {
  return (
    <div className={`text-input-wrap ${error ? 'has-error' : ''} ${success ? 'has-success' : ''} ${className}`.trim()}>
      {leftIcon ? <span className="text-input-icon" aria-hidden="true">{leftIcon}</span> : null}
      <input
        id={id}
        type="text"
        className="text-input"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        spellCheck={spellCheck}
        autoComplete={autoComplete}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
      />
      {clearable && value ? (
        <button type="button" className="text-input-clear" onClick={() => onChange('')} aria-label="入力をクリア">
          <X size={14} />
        </button>
      ) : null}
      {rightIcon ? <span className="text-input-icon" aria-hidden="true">{rightIcon}</span> : null}
      {error ? <span className="text-input-message text-input-message--error">{error}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* NumberInput                                                         */
/* ------------------------------------------------------------------ */

interface NumberInputProps {
  value: number | string;
  onChange: (value: string | number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  error?: string;
  className?: string;
  placeholder?: string;
}

export function NumberInput({ value, onChange, min, max, step = 1, disabled = false, error, className = '', placeholder }: NumberInputProps) {
  const clamp = (next: number) => {
    let result = next;
    if (min !== undefined) result = Math.max(min, result);
    if (max !== undefined) result = Math.min(max, result);
    return result;
  };
  const numeric = Number(value) || 0;

  return (
    <div className={`number-input-wrap ${error ? 'has-error' : ''} ${className}`.trim()}>
      <input
        type="number"
        className="number-input"
        value={value}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
      />
      <div className="number-input-stepper">
        <button type="button" onClick={() => onChange(clamp(numeric + step))} disabled={disabled || (max !== undefined && numeric >= max)} aria-label="増やす">+</button>
        <button type="button" onClick={() => onChange(clamp(numeric - step))} disabled={disabled || (min !== undefined && numeric <= min)} aria-label="減らす">−</button>
      </div>
      {error ? <span className="text-input-message text-input-message--error">{error}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Textarea                                                            */
/* ------------------------------------------------------------------ */

interface TextareaProps {
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  disabled?: boolean;
  error?: string;
  autoResize?: boolean;
  className?: string;
  spellCheck?: boolean;
  readOnly?: boolean;
  id?: string;
}

export function Textarea({ value, onChange, placeholder, rows = 4, maxLength, disabled = false, error, autoResize = false, className = '', spellCheck, readOnly, id }: TextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!autoResize || !ref.current) return;
    ref.current.style.height = 'auto';
    ref.current.style.height = `${ref.current.scrollHeight}px`;
  }, [value, autoResize]);

  return (
    <div className={`textarea-wrap ${error ? 'has-error' : ''} ${className}`.trim()}>
      <textarea
        ref={ref}
        id={id}
        className="textarea"
        value={value}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        readOnly={readOnly}
        spellCheck={spellCheck}
        onChange={(event) => onChange?.(event.target.value)}
        aria-invalid={Boolean(error)}
      />
      <div className="textarea-footer">
        {error ? <span className="text-input-message text-input-message--error">{error}</span> : <span />}
        {maxLength ? <span className="textarea-count">{value.length}/{maxLength}</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SearchInput                                                         */
/* ------------------------------------------------------------------ */

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function SearchInput({ value, onChange, placeholder = '検索', disabled = false, className = '' }: SearchInputProps) {
  return (
    <div className={`search-input-wrap ${className}`.trim()}>
      <span className="search-input-icon" aria-hidden="true">
        <Search size={16} />
      </span>
      <input
        type="search"
        className="search-input"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button type="button" className="search-input-clear" onClick={() => onChange('')} aria-label="検索をクリア">
          <X size={14} />
        </button>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CustomSwitch                                                        */
/* ------------------------------------------------------------------ */

interface CustomSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export function CustomSwitch({ checked, onChange, label, disabled = false, className = '' }: CustomSwitchProps) {
  return (
    <label className={`custom-switch-wrap ${disabled ? 'is-disabled' : ''} ${className}`.trim()}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`custom-switch ${checked ? 'is-on' : ''}`.trim()}
        onClick={() => onChange(!checked)}
      >
        <span className="custom-switch-thumb" />
      </button>
      {label ? <span className="custom-switch-label">{label}</span> : null}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* CustomSlider                                                        */
/* ------------------------------------------------------------------ */

interface CustomSliderProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  showValue?: boolean;
  className?: string;
}

export function CustomSlider({ value, onChange, min = 0, max = 100, step = 1, disabled = false, showValue = true, className = '', style }: CustomSliderProps & { style?: React.CSSProperties }) {
  return (
    <div className={`custom-slider-wrap ${className}`.trim()}>
      <input
        type="range"
        className="custom-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={style}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {showValue ? <span className="custom-slider-value">{value}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export interface TabItem {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function Tabs({ items, value, onChange, className = '' }: TabsProps) {
  return (
    <div className={`tabs ${className}`.trim()} role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={item.value === value}
          disabled={item.disabled}
          className={`tab ${item.value === value ? 'is-active' : ''}`.trim()}
          onClick={() => !item.disabled && onChange(item.value)}
        >
          {item.icon ? <span className="tab-icon" aria-hidden="true">{item.icon}</span> : null}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CustomColorPicker                                                   */
/* ------------------------------------------------------------------ */

interface CustomColorPickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function CustomColorPicker({ value, onChange, className = '', disabled = false }: CustomColorPickerProps & { disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const hex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#4f46e5';

  return (
    <div className={`color-picker-wrap ${className}`.trim()}>
      <button type="button" className="color-picker-trigger" disabled={disabled} onClick={() => setOpen((current) => !current)}>
        <span className="color-picker-swatch" style={{ background: hex }} aria-hidden="true" />
        <span className="color-picker-value">{hex}</span>
      </button>
      {open ? (
        <div className="color-picker-popover">
          <input type="color" className="color-picker-native" value={hex} onChange={(event) => onChange(event.target.value)} />
          <input type="text" className="color-picker-hex" value={hex} onChange={(event) => onChange(event.target.value)} />
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* DatePicker                                                          */
/* ------------------------------------------------------------------ */

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function DatePicker({ value, onChange, className = '' }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = value ? new Date(value) : null;
  const [view, setView] = useState(selected ?? new Date());

  const year = view.getFullYear();
  const month = view.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const days = Array.from({ length: daysInMonth }, (_, index) => index + 1);

  const selectDay = (day: number) => {
    const date = new Date(year, month, day);
    onChange(date.toISOString().slice(0, 10));
    setOpen(false);
  };

  return (
    <div className={`date-picker-wrap ${className}`.trim()}>
      <button type="button" className="date-picker-trigger" onClick={() => setOpen((current) => !current)}>
        {value || '日付を選択'}
      </button>
      {open ? (
        <div className="date-picker-popover">
          <div className="date-picker-header">
            <button type="button" onClick={() => setView(new Date(year, month - 1, 1))}>‹</button>
            <span>{year}年 {month + 1}月</span>
            <button type="button" onClick={() => setView(new Date(year, month + 1, 1))}>›</button>
          </div>
          <div className="date-picker-grid">
            {Array.from({ length: firstDay }).map((_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {days.map((day) => (
              <button
                key={day}
                type="button"
                className={`date-picker-day ${selected && selected.getDate() === day && selected.getMonth() === month && selected.getFullYear() === year ? 'is-selected' : ''}`.trim()}
                onClick={() => selectDay(day)}
              >
                {day}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* TimePicker                                                          */
/* ------------------------------------------------------------------ */

interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function TimePicker({ value, onChange, className = '' }: TimePickerProps) {
  const [hour, minute] = value ? value.split(':') : ['00', '00'];

  return (
    <div className={`time-picker-wrap ${className}`.trim()}>
      <CustomSelect
        value={hour}
        onChange={(next) => onChange(`${next}:${minute}`)}
        options={Array.from({ length: 24 }, (_, index) => ({ value: String(index).padStart(2, '0'), label: String(index).padStart(2, '0') }))}
      />
      <span>:</span>
      <CustomSelect
        value={minute}
        onChange={(next) => onChange(`${hour}:${next}`)}
        options={Array.from({ length: 60 }, (_, index) => ({ value: String(index).padStart(2, '0'), label: String(index).padStart(2, '0') }))}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CommandMenu                                                          */
/* ------------------------------------------------------------------ */

interface CommandMenuProps {
  open: boolean;
  onClose: () => void;
  items: { label: string; onSelect: () => void }[];
}

export function CommandMenu({ open, onClose, items }: CommandMenuProps) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = items.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="command-menu-overlay" onClick={onClose}>
      <div className="command-menu" onClick={(event) => event.stopPropagation()}>
        <input className="command-menu-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ツールを検索" autoFocus />
        <div className="command-menu-list">
          {filtered.map((item, index) => (
            <button key={index} type="button" className="command-menu-item" onClick={() => { item.onSelect(); onClose(); }}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ContextMenu                                                          */
/* ------------------------------------------------------------------ */

interface ContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: { label: string; onSelect: () => void; disabled?: boolean }[];
  onClose: () => void;
}

export function ContextMenu({ open, x, y, items, onClose }: ContextMenuProps) {
  useEffect(() => {
    if (!open) return;
    const handlePointer = () => onClose();
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="context-menu" style={{ top: y, left: x }} role="menu">
      {items.map((item, index) => (
        <button key={index} type="button" role="menuitem" disabled={item.disabled} className="context-menu-item" onClick={() => { if (item.disabled) return; item.onSelect(); onClose(); }}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
