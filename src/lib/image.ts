export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/bmp', 'image/tiff', 'image/x-icon'] as const;
export type ImageMime = (typeof IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_FILE_BYTES = 30 * 1024 * 1024;
export const MAX_CANVAS_DIMENSION = 16384;
export const MAX_CANVAS_PIXELS = 64_000_000;

export const IMAGE_FORMAT_LABELS: Record<ImageMime, string> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/avif': 'AVIF',
  'image/gif': 'GIF',
  'image/bmp': 'BMP',
  'image/tiff': 'TIFF',
  'image/x-icon': 'ICO',
};

export const INPUT_IMAGE_ACCEPT = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/heic',
  'image/heif',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
].join(',');

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

function extensionOf(file: File): string {
  const name = file.name.toLowerCase();
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1) : '';
}

export function detectImageType(file: File): string {
  const type = (file.type || '').toLowerCase();
  if (type) return type;
  const ext = extensionOf(file);
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
    gif: 'image/gif',
    bmp: 'image/bmp',
    tif: 'image/tiff',
    tiff: 'image/tiff',
    heic: 'image/heic',
    heif: 'image/heif',
    svg: 'image/svg+xml',
    ico: 'image/x-icon',
  };
  return map[ext] ?? 'application/octet-stream';
}

export function isSupportedImageType(type: string): type is ImageMime {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(type);
}

export function isSupportedInputImage(file: File): boolean {
  const type = detectImageType(file);
  return [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'image/bmp',
    'image/tiff',
    'image/heic',
    'image/heif',
    'image/svg+xml',
    'image/x-icon',
    'image/vnd.microsoft.icon',
  ].includes(type);
}

export function validateImageFile(file: File): string | null {
  if (!isSupportedInputImage(file)) {
    return '対応していない画像形式です。JPEG・PNG・WebP・AVIF・GIF・BMP・TIFF・HEIC・SVG・ICO のいずれかを選択してください。';
  }
  if (file.size === 0) {
    return 'ファイルが空です。別の画像を選択してください。';
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return '画像サイズが大きすぎます。30MB以下のファイルを選択してください。';
  }
  return null;
}

export async function decodeImageFile(file: File): Promise<DecodedImage> {
  const issue = validateImageFile(file);
  if (issue) throw new Error(issue);

  const type = detectImageType(file);

  if (type === 'image/heic' || type === 'image/heif') {
    const heic2any = (await import('heic2any')).default;
    const blob = (await heic2any({ blob: file, toType: 'image/png' })) as Blob;
    return decodeImageFile(new File([blob], file.name, { type: 'image/png' }));
  }

  if (type === 'image/tiff') {
    const UTIF = (await import('utif')).default ?? (await import('utif'));
    const buffer = await file.arrayBuffer();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ifds = (UTIF as any).decode(buffer);
    if (!ifds || !ifds.length) throw new Error('TIFF画像を読み込めませんでした。');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (UTIF as any).decodeImage(buffer, ifds[0]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rgba = (UTIF as any).toRGBA8(ifds[0]) as Uint8Array;
    const width = ifds[0].width as number;
    const height = ifds[0].height as number;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');
    const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
    context.putImageData(imageData, 0, 0);
    return {
      source: canvas,
      width,
      height,
      close: () => {},
    };
  }

  if (type === 'image/svg+xml') {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      await image.decode();
      if (image.naturalWidth === 0 || image.naturalHeight === 0) throw new Error('empty');
      return {
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error('SVG画像を読み込めませんでした。');
    }
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (bitmap.width === 0 || bitmap.height === 0) {
        bitmap.close();
        throw new Error('empty');
      }
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // fallback below
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    if (image.naturalWidth === 0 || image.naturalHeight === 0) {
      throw new Error('empty');
    }
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('画像を読み込めませんでした。ファイルが破損していないか確認してください。');
  }
}

export function validateOutputSize(width: number, height: number): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('幅と高さは1以上の整数で指定してください。');
  }
  if (width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION) {
    throw new Error(`幅と高さはそれぞれ${MAX_CANVAS_DIMENSION.toLocaleString('ja-JP')}px以下にしてください。`);
  }
  if (width * height > MAX_CANVAS_PIXELS) {
    throw new Error('出力する画像の画素数が大きすぎます。幅または高さを小さくしてください。');
  }
}

function encodeBmp(imageData: ImageData, width: number, height: number): Blob {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelSize = rowSize * height;
  const fileSize = 54 + pixelSize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  view.setUint8(0, 0x42);
  view.setUint8(1, 0x4d);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelSize, true);
  view.setInt32(38, 2835, true);
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);
  const data = imageData.data;
  let offset = 54;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      view.setUint8(offset++, data[i + 2]);
      view.setUint8(offset++, data[i + 1]);
      view.setUint8(offset++, data[i]);
    }
    for (let p = 0; p < rowSize - width * 3; p++) view.setUint8(offset++, 0);
  }
  return new Blob([buffer], { type: 'image/bmp' });
}

async function encodeIco(pngBlob: Blob, width: number, height: number): Promise<Blob> {
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const header = new ArrayBuffer(6);
  const hv = new DataView(header);
  hv.setUint16(0, 0, true);
  hv.setUint16(2, 1, true);
  hv.setUint16(4, 1, true);
  const dir = new ArrayBuffer(16);
  const dv = new DataView(dir);
  dv.setUint8(0, width >= 256 ? 0 : width);
  dv.setUint8(1, height >= 256 ? 0 : height);
  dv.setUint8(2, 0);
  dv.setUint8(3, 0);
  dv.setUint16(4, 1, true);
  dv.setUint16(6, 32, true);
  dv.setUint32(8, pngBytes.length, true);
  dv.setUint32(12, 22, true);
  const out = new Uint8Array(6 + 16 + pngBytes.length);
  out.set(new Uint8Array(header), 0);
  out.set(new Uint8Array(dir), 6);
  out.set(pngBytes, 22);
  return new Blob([out], { type: 'image/x-icon' });
}

async function encodeGif(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gifModule: any = await import('gif.js/dist/gif.js');
  const GIF = gifModule.default || gifModule.GIF || gifModule;
  return new Promise<Blob>((resolve, reject) => {
    const gif = new GIF({
      workers: 2,
      quality: Math.max(1, Math.round((1 - quality) * 10 + 1)),
      width: canvas.width,
      height: canvas.height,
      workerScript: new URL('gif.js/dist/gif.worker.js', import.meta.url).href,
    });
    gif.addFrame(canvas, { delay: 100, copy: true });
    gif.on('finished', (blob: Blob) => resolve(blob));
    gif.on('abort', () => reject(new Error('GIFの生成に失敗しました。')));
    gif.render();
  });
}

export async function renderImage(
  source: CanvasImageSource,
  width: number,
  height: number,
  mime: ImageMime,
  quality = 0.9,
  background = '#ffffff',
): Promise<Blob> {
  validateOutputSize(width, height);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('このブラウザでは画像の描画に対応していません。');
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  if (mime === 'image/jpeg' || mime === 'image/bmp') {
    context.fillStyle = background || '#ffffff';
    context.fillRect(0, 0, width, height);
  }

  context.drawImage(source, 0, 0, width, height);

  if (mime === 'image/bmp') {
    const imageData = context.getImageData(0, 0, width, height);
    return encodeBmp(imageData, width, height);
  }

  if (mime === 'image/tiff') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const UTIF: any = await import('utif');
    const imageData = context.getImageData(0, 0, width, height);
    const buffer = (UTIF.default?.encodeImage ?? UTIF.encodeImage)(imageData.data, width, height);
    return new Blob([new Uint8Array(buffer)], { type: 'image/tiff' });
  }

  if (mime === 'image/x-icon') {
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) throw new Error('ICO用のPNGを生成できませんでした。');
    return encodeIco(pngBlob, width, height);
  }

  if (mime === 'image/gif') {
    return encodeGif(canvas, quality);
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    if (mime === 'image/png') {
      canvas.toBlob(resolve, mime);
    } else {
      canvas.toBlob(resolve, mime, Math.min(1, Math.max(0.01, quality)));
    }
  });

  if (!blob) {
    throw new Error('画像を書き出せませんでした。画像のサイズを小さくして再度お試しください。');
  }
  if (blob.type !== mime) {
    throw new Error(`このブラウザは${IMAGE_FORMAT_LABELS[mime]}形式への書き出しに対応していません。別の形式を選んでください。`);
  }
  return blob;
}

export async function encodeMultiSizeIco(pngEntries: { size: number; blob: Blob }[]): Promise<Blob> {
  const entries = await Promise.all(
    pngEntries.map(async (entry) => ({
      size: entry.size,
      bytes: new Uint8Array(await entry.blob.arrayBuffer()),
    })),
  );
  const headerSize = 6;
  const dirSize = 16 * entries.length;
  let offset = headerSize + dirSize;
  const header = new ArrayBuffer(6);
  const headerView = new DataView(header);
  headerView.setUint16(0, 0, true);
  headerView.setUint16(2, 1, true);
  headerView.setUint16(4, entries.length, true);
  const directory = new ArrayBuffer(dirSize);
  const directoryView = new DataView(directory);
  entries.forEach((entry, index) => {
    const base = index * 16;
    directoryView.setUint8(base, entry.size >= 256 ? 0 : entry.size);
    directoryView.setUint8(base + 1, entry.size >= 256 ? 0 : entry.size);
    directoryView.setUint8(base + 2, 0);
    directoryView.setUint8(base + 3, 0);
    directoryView.setUint16(base + 4, 1, true);
    directoryView.setUint16(base + 6, 32, true);
    directoryView.setUint32(base + 8, entry.bytes.length, true);
    directoryView.setUint32(base + 12, offset, true);
    offset += entry.bytes.length;
  });
  const total =
    header.byteLength + directory.byteLength + entries.reduce((sum, entry) => sum + entry.bytes.length, 0);
  const output = new Uint8Array(total);
  let position = 0;
  output.set(new Uint8Array(header), position);
  position += header.byteLength;
  output.set(new Uint8Array(directory), position);
  position += directory.byteLength;
  entries.forEach((entry) => {
    output.set(entry.bytes, position);
    position += entry.bytes.length;
  });
  return new Blob([output], { type: 'image/x-icon' });
}

export async function supportsImageEncode(mime: ImageMime): Promise<boolean> {
  if (mime === 'image/bmp' || mime === 'image/tiff' || mime === 'image/x-icon' || mime === 'image/gif') return true;
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.9));
  return blob?.type === mime;
}

export function extensionForMime(mime: ImageMime): string {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/avif') return 'avif';
  if (mime === 'image/gif') return 'gif';
  if (mime === 'image/bmp') return 'bmp';
  if (mime === 'image/tiff') return 'tiff';
  return 'ico';
}

export function defaultTargetMime(inputMime: ImageMime | string): ImageMime {
  if (inputMime === 'image/png') return 'image/jpeg';
  if (inputMime === 'image/jpeg') return 'image/webp';
  if (inputMime === 'image/webp') return 'image/avif';
  return 'image/png';
}
