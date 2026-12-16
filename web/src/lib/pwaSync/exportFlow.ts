import type { OpeningBalanceSetting } from "../openingBalance";
import type { Category, MonthlyBudget, Transaction } from "../../types";
import { buildSyncPayload, encodeSyncPayloadAsync } from "./index";

export async function copySyncCodeForTransactions(
  allTransactions: Transaction[],
  categories: Category[],
  toExport: Transaction[],
  markExported: (ids: string[]) => Promise<void>,
  openingBalance?: OpeningBalanceSetting | null,
  extras?: {
    deletedTransactionIds?: string[];
    budgets?: MonthlyBudget[];
  },
): Promise<void> {
  const deleted = extras?.deletedTransactionIds ?? [];
  const budgets = extras?.budgets ?? [];
  if (toExport.length === 0 && deleted.length === 0 && budgets.length === 0) return;
  const payload = buildSyncPayload(
    allTransactions,
    categories,
    toExport,
    openingBalance,
    extras,
  );
  const code = await encodeSyncPayloadAsync(payload);
  await navigator.clipboard.writeText(code);
  if (toExport.length > 0) await markExported(toExport.map((t) => t.id));
}
