export function priceWithMarkup(cost: number, markup: number) {
  if (!Number.isFinite(cost) || cost < 0) throw new Error("Cost must be a non-negative number");
  if (!Number.isFinite(markup) || markup < 0) throw new Error("Markup must be non-negative");
  return Math.round(cost * (1 + markup / 100) * 10000) / 10000;
}

export function marginPercent(cost: number, sellRate: number) {
  if (cost <= 0) return 0;
  return ((sellRate - cost) / cost) * 100;
}
