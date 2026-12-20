import fs from 'node:fs';
import path from 'node:path';

const srcDir = path.resolve(process.cwd(), 'src');
const files: string[] = [];

function walk(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) files.push(full);
  }
}
walk(srcDir);

const uiSource = fs.readFileSync(path.join(srcDir, 'components', 'ui.tsx'), 'utf8');
const exportedComponents = Array.from(uiSource.matchAll(/export function (\w+)/g)).map((m) => m[1]);

const nativeInputByType: Record<string, number> = {};
let nativeTextarea = 0;
let nativeSelect = 0;
let totalNativeInput = 0;

const componentUsage: Record<string, number> = {};
for (const c of exportedComponents) componentUsage[c] = 0;

const toastCalls = { notify: 0, files: 0 };
const fileDropzoneFiles = new Set<string>();

const fixedColors: string[] = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(process.cwd(), file);

  // native inputs
  const inputMatches = content.match(/<input\b[^>]*>/g) || [];
  for (const tag of inputMatches) {
    // skip common component internals? We count all, but mark ui.tsx separately
    const typeMatch = tag.match(/type\s*=\s*["']([^"']+)["']/);
    const type = typeMatch ? typeMatch[1] : 'text (no type)';
    nativeInputByType[type] = (nativeInputByType[type] || 0) + 1;
    totalNativeInput++;
  }

  nativeTextarea += (content.match(/<textarea(?:\s|>)/g) || []).length;
  nativeSelect += (content.match(/<select(?:\s|>)/g) || []).length;

  for (const c of exportedComponents) {
    const re = new RegExp(`<${c}\\b`, 'g');
    const count = (content.match(re) || []).length;
    componentUsage[c] += count;
  }

  const notifyCount = (content.match(/\bnotify\s*\(/g) || []).length;
  if (notifyCount > 0) {
    toastCalls.notify += notifyCount;
    toastCalls.files++;
  }

  if (content.includes('FileDropzone')) {
    fileDropzoneFiles.add(rel);
  }

  // fixed colors: hex literals outside ui.tsx
  if (!file.endsWith('ui.tsx')) {
    const hexes = content.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    if (hexes.length > 0) fixedColors.push(`${rel}: ${hexes.length}`);
  }
}

const routesFile = path.join(srcDir, 'App.tsx');
const routeMatches = fs.readFileSync(routesFile, 'utf8').match(/<Route\b/g) || [];
const routeCount = routeMatches.length;

const toolFiles = files.filter((f) => f.includes(`${path.sep}tools${path.sep}`));

const report = {
  totalSourceFiles: files.length,
  routeCount,
  toolPageCount: toolFiles.length,
  nativeInput: {
    total: totalNativeInput,
    byType: nativeInputByType,
  },
  nativeTextarea,
  nativeSelect,
  commonComponents: componentUsage,
  toast: toastCalls,
  fileDropzonePages: fileDropzoneFiles.size,
  fileDropzoneFiles: Array.from(fileDropzoneFiles).sort(),
  fixedColorOccurrences: fixedColors,
};

const outDir = path.resolve(process.cwd(), 'audit-output');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'audit-ui.json'), JSON.stringify(report, null, 2));

const md = `# UI Audit

- Source files: ${report.totalSourceFiles}
- Routes: ${report.routeCount}
- Tool pages: ${report.toolPageCount}
- Native input total: ${report.nativeInput.total}
- Native textarea: ${report.nativeTextarea}
- Native select: ${report.nativeSelect}
- Toast notify calls: ${report.toast.notify} across ${report.toast.files} files
- FileDropzone pages: ${report.fileDropzonePages}

## Native input by type
${Object.entries(report.nativeInput.byType).map(([k, v]) => `- ${k}: ${v}`).join('\\n')}

## Common component usage
${Object.entries(report.commonComponents).map(([k, v]) => `- ${k}: ${v}`).join('\\n')}
`;
fs.writeFileSync(path.join(outDir, 'audit-ui.md'), md);

console.log(JSON.stringify(report, null, 2));
