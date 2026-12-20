import { HardDrive, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  CustomSelect,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  Textarea,
  NumberInput,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { downloadText } from '../lib/download';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;
type Unit = (typeof UNITS)[number];

function factor(base: number, unit: Unit): number {
  const index = UNITS.indexOf(unit);
  return Math.pow(base, index);
}

function formatNumber(value: number, decimals: number, rounding: 'round' | 'floor' | 'ceil'): string {
  const multiplier = Math.pow(10, decimals);
  let rounded = value * multiplier;
  if (rounding === 'floor') rounded = Math.floor(rounded);
  else if (rounding === 'ceil') rounded = Math.ceil(rounded);
  else rounded = Math.round(rounded);
  return (rounded / multiplier).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export default function FileSizeTool() {
  const [value, setValue] = useState('1');
  const [from, setFrom] = useState<Unit>('MB');
  const [to, setTo] = useState<Unit>('GB');
  const [base, setBase] = useState<'1000' | '1024'>('1024');
  const [decimals, setDecimals] = useState('2');
  const [rounding, setRounding] = useState<'round' | 'floor' | 'ceil'>('round');
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compareA, setCompareA] = useState('1');
  const [unitA, setUnitA] = useState<Unit>('GB');
  const [compareB, setCompareB] = useState('1024');
  const [unitB, setUnitB] = useState<Unit>('MB');
  const [compareResult, setCompareResult] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      setError('0以上の数値を入力してください。');
      setResult(null);
      return;
    }
    const b = Number(base);
    const inBytes = numeric * factor(b, from);
    const converted = inBytes / factor(b, to);
    const decimalsNumber = Math.min(Math.max(Number(decimals) || 0, 0), 10);
    setResult(`${formatNumber(converted, decimalsNumber, rounding)} ${to}`);
    setError(null);
  };

  const runCompare = () => {
    const a = Number(compareA);
    const b = Number(compareB);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) {
      setCompareResult('0以上の数値を入力してください。');
      return;
    }
    const baseNumber = Number(base);
    const bytesA = a * factor(baseNumber, unitA);
    const bytesB = b * factor(baseNumber, unitB);
    const ratio = bytesB === 0 ? Infinity : bytesA / bytesB;
    setCompareResult(`A = ${bytesA.toLocaleString()} B, B = ${bytesB.toLocaleString()} B, A/B = ${ratio.toFixed(4)}, 差分 = ${Math.abs(bytesA - bytesB).toLocaleString()} B`);
  };

  return (
    <div className="tool-stack">
      <div className="options-grid">
        <div className="field">
          <label className="field-label">値</label>
          <NumberInput min={0} value={value} onChange={(next) => setValue(String(next))} />
        </div>
        <div className="field">
          <label className="field-label">変換元</label>
          <CustomSelect<Unit> value={from} onChange={setFrom} options={UNITS.map((u) => ({ value: u, label: u }))} />
        </div>
        <div className="field">
          <label className="field-label">変換先</label>
          <CustomSelect<Unit> value={to} onChange={setTo} options={UNITS.map((u) => ({ value: u, label: u }))} />
        </div>
      </div>
      <div className="option-bar">
        <div className="option-bar-item">
          <span className="field-label">基準</span>
          <SegmentedControl options={[{ value: '1000', label: '10進法 (1000)' }, { value: '1024', label: '2進法 (1024)' }]} value={base} onChange={(v) => setBase(v as '1000' | '1024')} ariaLabel="基準" />
        </div>
        <div className="field">
          <label className="field-label">小数桁</label>
          <NumberInput min={0} max={10} value={decimals} onChange={(next) => setDecimals(String(next))} />
        </div>
        <div className="field">
          <label className="field-label">丸め</label>
          <CustomSelect<'round' | 'floor' | 'ceil'> value={rounding} onChange={setRounding} options={[{ value: 'round', label: '四捨五入' }, { value: 'floor', label: '切り捨て' }, { value: 'ceil', label: '切り上げ' }]} />
        </div>
      </div>
      <RunBar onRun={run} onReset={() => { setValue('1'); setResult(null); setError(null); }} runLabel="変換する" />
      {error ? <div className="error-banner">{error}</div> : null}
      <OutputPanel title="変換結果" actions={<><CopyButton text={result ?? ''} onCopy={copy} label="コピー" message="結果をコピーしました" disabled={!result} /><button className="btn btn--secondary btn--sm" disabled={!result} onClick={() => result && downloadText(result, 'file-size.txt')}><Download size={15} />保存</button></>}>
        {result ? <Textarea rows={3} value={result} /> : <Placeholder icon={HardDrive} title="結果がここに表示されます" description="値と単位を入力してください。" />}
      </OutputPanel>

      <OutputPanel title="ファイルサイズ比較">
        <div className="options-grid">
          <div className="field">
            <label className="field-label">A</label>
            <NumberInput min={0} value={compareA} onChange={(next) => setCompareA(String(next))} />
            <CustomSelect<Unit> value={unitA} onChange={setUnitA} options={UNITS.map((u) => ({ value: u, label: u }))} />
          </div>
          <div className="field">
            <label className="field-label">B</label>
            <NumberInput min={0} value={compareB} onChange={(next) => setCompareB(String(next))} />
            <CustomSelect<Unit> value={unitB} onChange={setUnitB} options={UNITS.map((u) => ({ value: u, label: u }))} />
          </div>
        </div>
        <RunBar onRun={runCompare} onReset={() => { setCompareA('1'); setCompareB('1024'); setCompareResult(null); }} runLabel="比較する" />
        {compareResult ? <pre className="code-output">{compareResult}</pre> : null}
      </OutputPanel>
      <p className="tool-note">10進法はストレージメーカーの表示（1KB=1000B）に近く、2進法はOSの表示（1KiB=1024B）に近いです。実際の容量表示は機器やOSにより異なります。</p>
    </div>
  );
}