import { bytesToBase64Url, base64UrlToBytes } from "./codec";
import { browserGunzip, browserGzip } from "./gzipBrowser";
import {
  budgetRecordsFromBudgets,
  mergeSyncPayload,
  previewSyncPayload,
  recordsFromTransactions,
  isValidTransactionId,
} from "./merge";
import type { OpeningBalanceSetting } from "../openingBalance";
import type { SyncPayload } from "./types";
import { PWA_SYNC_PREFIX } from "./types";
import type { Category, MonthlyBudget, Transaction } from "../../types";

export {
  PWA_SYNC_PREFIX,
  mergeSyncPayload,
  previewSyncPayload,
  recordsFromTransactions,
  budgetRecordsFromBudgets,
  isValidTransactionId,
};
export type { SyncPayload, SyncTransactionRecord, SyncBudgetRecord } from "./types";
export { encodeSyncCode, decodeSyncCode } from "./codec";

export function listUnsyncedTransactions(transactions: Transaction[]): Transaction[] {
  return transactions.filter((t) => !t.pwaSyncExportedAt);
}

export function buildSyncPayload(
  transactions: Transaction[],
  categories: Category[],
  unsynced: Transaction[],
  openingBalance?: OpeningBalanceSetting | null,
  extras?: {
    deletedTransactionIds?: string[];
    budgets?: MonthlyBudget[];
  },
): SyncPayload {
  const payload: SyncPayload = {
    v: 1,
    exportedAt: new Date().toISOString(),
    transactions: recordsFromTransactions(
      transactions,
      categories,
      unsynced.map((t) => t.id),
    ),
  };
  if (openingBalance) {
    payload.openingBalance = {
      amount: openingBalance.amount,
      updatedAt: openingBalance.updatedAt,
    };
  }
  const deleted = (extras?.deletedTransactionIds ?? []).filter((id) =>
    isValidTransactionId(id),
  );
  if (deleted.length > 0) payload.deletedTransactionIds = deleted;
  if (extras?.budgets && extras.budgets.length > 0) {
    payload.budgets = budgetRecordsFromBudgets(extras.budgets, categories);
  }
  return payload;
}

export async function encodeSyncPayloadAsync(payload: SyncPayload): Promise<string> {
  const json = JSON.stringify(payload);
  const bytes = await browserGzip(json);
  return `${PWA_SYNC_PREFIX}${bytesToBase64Url(bytes)}`;
}

export async function decodeSyncPayloadAsync(code: string): Promise<SyncPayload> {
  const trimmed = code.trim();
  if (!trimmed.startsWith(PWA_SYNC_PREFIX)) {
    throw new Error("invalid_sync_prefix");
  }
  const body = trimmed.slice(PWA_SYNC_PREFIX.length);
  const bytes = base64UrlToBytes(body);
  const json = await browserGunzip(bytes);
  const parsed = JSON.parse(json) as SyncPayload;
  if (parsed.v !== 1 || !Array.isArray(parsed.transactions)) {
    throw new Error("invalid_sync_payload");
  }
  return parsed;
}
