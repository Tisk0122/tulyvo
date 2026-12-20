function formatUuidFromBytes(bytes: Uint8Array): string {
  const hex: string[] = [];
  for (let index = 0; index < bytes.length; index += 1) {
    hex.push(bytes[index].toString(16).padStart(2, '0'));
  }
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex
    .slice(8, 10)
    .join('')}-${hex.slice(10, 16).join('')}`;
}

export function generateUuidV4(): string {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('このブラウザは安全な乱数生成に対応していません。');
  }

  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuidFromBytes(bytes);
}

export function generateUuids(count: number, uppercase = false): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    throw new Error('生成する件数は1から100の整数で指定してください。');
  }

  const uuids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const uuid = generateUuidV4();
    uuids.push(uppercase ? uuid.toUpperCase() : uuid);
  }
  return uuids;
}
