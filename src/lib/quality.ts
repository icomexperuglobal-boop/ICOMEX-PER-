import type { QualityOption } from "@/types/domain";

export function parseQualityOptions(json: string): QualityOption[] {
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) return parsed;
    return [];
  } catch {
    return [];
  }
}

/**
 * Weighted total score = sum(categoryAvgScore * categoryWeight) across all
 * distinct categories present in the criteria list, where categoryAvgScore
 * is the mean of the (0..maxOptionScore) responses within that category.
 * Mirrors the "Evaluación Temática" / "Evaluación Metodológica" pattern from
 * the reviewer's original spreadsheet, but fully configurable.
 */
export function computeTotalScore(
  criteria: { id: string; category: string; weight: number }[],
  responses: { criterionId: string; score: number }[]
): number {
  const byCategory = new Map<string, { weight: number; scores: number[] }>();
  for (const c of criteria) {
    if (!byCategory.has(c.category)) byCategory.set(c.category, { weight: c.weight, scores: [] });
  }
  const scoreByCriterion = new Map(responses.map((r) => [r.criterionId, r.score]));
  for (const c of criteria) {
    const entry = byCategory.get(c.category)!;
    const s = scoreByCriterion.get(c.id);
    if (typeof s === "number") entry.scores.push(s);
  }
  let total = 0;
  for (const { weight, scores } of byCategory.values()) {
    if (scores.length === 0) continue;
    const sum = scores.reduce((a, b) => a + b, 0);
    total += sum * weight;
  }
  return Math.round(total * 100) / 100;
}
