export interface GifFrameData {
  imageData: ImageData;
  delay: number;
}

export interface DecodedGifAnimation {
  width: number;
  height: number;
  loop: number | null;
  frames: GifFrameData[];
}

function frameToCanvas(frame: GifFrameData, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');
  const source = document.createElement('canvas');
  source.width = frame.imageData.width;
  source.height = frame.imageData.height;
  const sourceContext = source.getContext('2d');
  if (!sourceContext) throw new Error('このブラウザでは画像の描画に対応していません。');
  sourceContext.putImageData(frame.imageData, 0, 0);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

export async function decodeGifAnimation(file: File): Promise<DecodedGifAnimation> {
  const { parseGIF, decompressFrames } = await import('gifuct-js');
  const buffer = await file.arrayBuffer();
  let parsed: ReturnType<typeof parseGIF>;
  try {
    parsed = parseGIF(buffer);
  } catch {
    throw new Error('GIFを解析できませんでした。ファイルが破損していないか確認してください。');
  }
  const width = parsed.lsd.width;
  const height = parsed.lsd.height;
  if (!width || !height) throw new Error('GIFのサイズを取得できませんでした。');
  let loop: number | null = null;
  for (const item of parsed.frames as unknown[]) {
    const candidate = item as { application?: { id?: string; blocks?: Uint8Array } };
    if (candidate.application?.id?.startsWith('NETSCAPE') && candidate.application.blocks && candidate.application.blocks.length >= 3) {
      const blocks = candidate.application.blocks;
      if (blocks[0] === 1) {
        loop = blocks[1] + (blocks[2] << 8);
      }
    }
  }
  const rawFrames = decompressFrames(parsed, true);
  if (rawFrames.length === 0) throw new Error('GIFにフレームが見つかりませんでした。');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');
  const frames: GifFrameData[] = [];
  for (const raw of rawFrames) {
    const previous = raw.disposalType === 3 ? context.getImageData(0, 0, width, height) : null;
    const patch = new ImageData(new Uint8ClampedArray(raw.patch), raw.dims.width, raw.dims.height);
    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = raw.dims.width;
    patchCanvas.height = raw.dims.height;
    const patchContext = patchCanvas.getContext('2d');
    if (!patchContext) throw new Error('このブラウザでは画像の描画に対応していません。');
    patchContext.putImageData(patch, 0, 0);
    context.drawImage(patchCanvas, raw.dims.left, raw.dims.top);
    frames.push({ imageData: context.getImageData(0, 0, width, height), delay: raw.delay || 100 });
    if (raw.disposalType === 2) {
      context.clearRect(raw.dims.left, raw.dims.top, raw.dims.width, raw.dims.height);
    } else if (raw.disposalType === 3 && previous) {
      context.putImageData(previous, 0, 0);
    }
  }
  return { width, height, loop, frames };
}

export async function encodeGifAnimation(
  frames: GifFrameData[],
  options: { width: number; height: number; loop: number | null; speed: number; quality?: number },
): Promise<Blob> {
  if (frames.length === 0) throw new Error('フレームがありません。');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gifModule: any = await import('gif.js/dist/gif.js');
  const GIF = gifModule.default || gifModule.GIF || gifModule;
  return new Promise<Blob>((resolve, reject) => {
    const gif = new GIF({
      workers: 2,
      quality: Math.max(1, Math.min(20, Math.round((1 - (options.quality ?? 0.9)) * 20 + 1))),
      width: options.width,
      height: options.height,
      repeat: options.loop === null ? 0 : Math.max(0, options.loop),
      workerScript: new URL('gif.js/dist/gif.worker.js', import.meta.url).href,
    });
    for (const frame of frames) {
      const canvas = frameToCanvas(frame, options.width, options.height);
      gif.addFrame(canvas, {
        delay: Math.max(20, Math.round(frame.delay / Math.max(0.05, options.speed))),
        copy: true,
      });
    }
    gif.on('finished', (blob: Blob) => resolve(blob));
    gif.on('abort', () => reject(new Error('GIFの生成に失敗しました。')));
    gif.render();
  });
}
