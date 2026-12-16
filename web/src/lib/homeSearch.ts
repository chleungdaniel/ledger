import type { Category, Transaction } from "../types";

function amountMatches(amount: number, query: string): boolean {
  if (String(amount).includes(query)) return true;
  const numeric = Number(query.replace(/hk\$/i, "").replace(/[$,\s]/g, ""));
  return Number.isFinite(numeric) && Math.abs(amount - numeric) < 0.001;
}

export function filterTransactionsByQuery(
  transactions: Transaction[],
  categories: Category[],
  query: string,
): Transaction[] {
  const q = query.trim().toLowerCase();
  if (!q) return transactions;
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return transactions.filter((tx) => {
    if (tx.note.toLowerCase().includes(q)) return true;
    const categoryName = names.get(tx.categoryId) ?? "";
    if (categoryName.toLowerCase().includes(q)) return true;
    return amountMatches(tx.amount, q);
  });
}
