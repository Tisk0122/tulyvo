export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

export const PASSWORD_SETS = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
} as const;

export type PasswordSetKey = keyof typeof PASSWORD_SETS;

export const PASSWORD_LIMITS = { min: 4, max: 128, defaultValue: 20 } as const;

export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: PASSWORD_LIMITS.defaultValue,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
  excludeAmbiguous: false,
};

const AMBIGUOUS_CHARACTERS = new Set(['0', 'O', '1', 'l', 'I', '|']);

export interface PasswordStrength {
  level: 1 | 2 | 3 | 4;
  label: '弱い' | '普通' | '強い' | '非常に強い';
}

export interface PasswordResult {
  password: string;
  entropyBits: number;
  poolSize: number;
  strength: PasswordStrength;
}

function secureRandomInt(maxExclusive: number): number {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('このブラウザは安全な乱数生成に対応していません。');
  }
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % maxExclusive;
}

export function strengthFromEntropy(entropyBits: number): PasswordStrength {
  if (entropyBits < 45) return { level: 1, label: '弱い' };
  if (entropyBits < 65) return { level: 2, label: '普通' };
  if (entropyBits < 90) return { level: 3, label: '強い' };
  return { level: 4, label: '非常に強い' };
}

export function generatePassword(options: PasswordOptions): PasswordResult {
  if (!Number.isInteger(options.length) || options.length < PASSWORD_LIMITS.min || options.length > PASSWORD_LIMITS.max) {
    throw new Error(`文字数は${PASSWORD_LIMITS.min}から${PASSWORD_LIMITS.max}の整数で指定してください。`);
  }

  const activeSets: string[] = [];
  (Object.keys(PASSWORD_SETS) as PasswordSetKey[]).forEach((key) => {
    if (!options[key]) return;
    let characters: string = PASSWORD_SETS[key];
    if (options.excludeAmbiguous) {
      characters = Array.from(characters)
        .filter((character) => !AMBIGUOUS_CHARACTERS.has(character))
        .join('');
    }
    if (characters.length > 0) activeSets.push(characters);
  });

  if (activeSets.length === 0) {
    throw new Error('使用する文字の種類を1つ以上選択してください。');
  }
  if (options.length < activeSets.length) {
    throw new Error('選択した文字の種類に対して文字数が足りません。文字数を増やすか、種類を減らしてください。');
  }

  const pool = activeSets.join('');
  const characters: string[] = [];

  // 選んだ種類がすべて1文字以上含まれるようにする
  for (const set of activeSets) {
    characters.push(set[secureRandomInt(set.length)]);
  }
  while (characters.length < options.length) {
    characters.push(pool[secureRandomInt(pool.length)]);
  }

  // Fisher-Yates 法で並びをランダムにする
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = secureRandomInt(index + 1);
    [characters[index], characters[swapIndex]] = [characters[swapIndex], characters[index]];
  }

  const entropyBits = options.length * Math.log2(pool.length);
  return {
    password: characters.join(''),
    entropyBits,
    poolSize: pool.length,
    strength: strengthFromEntropy(entropyBits),
  };
}
