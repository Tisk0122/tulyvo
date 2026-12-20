import { CATEGORY_MAP } from '../data/categories';
import { TOOLS, getPopularTools } from '../data/tools';
import type { ToolMeta } from '../types/tool';

function normalize(value: string): string {
  return value.normalize('NFKC').toLowerCase();
}

interface IndexedTool {
  tool: ToolMeta;
  name: string;
  description: string;
  keywords: string[];
  categories: string[];
}

const INDEX: IndexedTool[] = TOOLS.map((tool) => ({
  tool,
  name: normalize(tool.name),
  description: normalize(`${tool.shortDescription} ${tool.description}`),
  keywords: tool.keywords.map(normalize),
  categories: tool.categories.flatMap((id) => [normalize(CATEGORY_MAP[id].name), normalize(CATEGORY_MAP[id].shortName)]),
}));

function tokenScore(entry: IndexedTool, token: string): number {
  let score = 0;

  if (entry.name === token) score += 30;
  else if (entry.name.startsWith(token)) score += 18;
  else if (entry.name.includes(token)) score += 12;

  for (const keyword of entry.keywords) {
    if (keyword === token) {
      score += 10;
      break;
    }
    if (keyword.startsWith(token)) {
      score += 7;
      break;
    }
    if (keyword.includes(token)) {
      score += 5;
      break;
    }
  }

  if (entry.categories.some((category) => category.includes(token))) score += 4;
  if (entry.description.includes(token)) score += 2;

  return score;
}

/**
 * ツール名・説明・キーワード・カテゴリーを横断して検索する。
 * 空白区切りの語は AND 条件。空のクエリでは人気順のツールを返す。
 */
export function searchTools(query: string): ToolMeta[] {
  const normalizedQuery = normalize(query).trim();
  if (!normalizedQuery) return getPopularTools();

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const results: { tool: ToolMeta; score: number }[] = [];

  for (const entry of INDEX) {
    let total = 0;
    let matchedAll = true;

    for (const token of tokens) {
      const score = tokenScore(entry, token);
      if (score === 0) {
        matchedAll = false;
        break;
      }
      total += score;
    }

    if (!matchedAll) continue;
    if (entry.name.includes(normalizedQuery)) total += 10;
    if (entry.keywords.includes(normalizedQuery)) total += 6;

    results.push({ tool: entry.tool, score: total });
  }

  return results
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const rankA = a.tool.popularRank ?? Number.MAX_SAFE_INTEGER;
      const rankB = b.tool.popularRank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      return a.tool.name.localeCompare(b.tool.name, 'ja');
    })
    .map((result) => result.tool);
}
