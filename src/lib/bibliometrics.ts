export function countBy(items: string[]): { key: string; count: number }[] {
  const map = new Map<string, number>();
  for (const raw of items) {
    const v = raw.trim();
    if (!v) continue;
    map.set(v, (map.get(v) ?? 0) + 1);
  }
  return [...map.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

export function countByMultiValue(items: string[], separator = ";"): { key: string; count: number }[] {
  const flat = items.flatMap((v) => v.split(separator));
  return countBy(flat);
}

export function topN(items: { key: string; count: number }[], n: number): { key: string; count: number }[] {
  if (items.length <= n) return items;
  const head = items.slice(0, n);
  const rest = items.slice(n).reduce((s, i) => s + i.count, 0);
  return [...head, { key: "Otros", count: rest }];
}
