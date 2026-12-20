export type HashAlgorithm = 'SHA-256' | 'SHA-384' | 'SHA-512';

export const HASH_ALGORITHMS: { value: HashAlgorithm; label: string; bits: number }[] = [
  { value: 'SHA-256', label: 'SHA-256', bits: 256 },
  { value: 'SHA-384', label: 'SHA-384', bits: 384 },
  { value: 'SHA-512', label: 'SHA-512', bits: 512 },
];

export async function hashText(text: string, algorithm: HashAlgorithm): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('この環境ではWeb Crypto APIを利用できません。HTTPSまたはlocalhostで開いてください。');
  }

  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest(algorithm, data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
