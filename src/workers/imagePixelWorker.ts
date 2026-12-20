interface TransparentRequest {
  type: 'transparent';
  data: Uint8ClampedArray;
  target: { r: number; g: number; b: number };
  threshold: number;
}

const post = self.postMessage.bind(self) as (message: unknown, transfer: Transferable[]) => void;

self.addEventListener('message', (event) => {
  const request = (event as MessageEvent<TransparentRequest>).data;
  if (request.type !== 'transparent') return;
  const data = request.data;
  const { r, g, b } = request.target;
  const thresholdSq = request.threshold * request.threshold;
  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - r;
    const dg = data[i + 1] - g;
    const db = data[i + 2] - b;
    if (dr * dr + dg * dg + db * db <= thresholdSq) {
      data[i + 3] = 0;
    }
  }
  post({ data }, [data.buffer]);
});
