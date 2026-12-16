import type { TransactionType } from "../../types";

export const PWA_SYNC_PREFIX = "LEDGERSYNC1:";

export interface SyncTransactionRecord {
  id: string;
  amount: number;
  type: TransactionType;
  categoryName: string;
  categoryType: TransactionType;
  date: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyncOpeningBalance {
  amount: number;
  updatedAt: string;
}

/** Null categoryName is the month's total budget. */
export interface SyncBudgetRecord {
  year: number;
  month: number;
  amount: number;
  categoryName: string | null;
  categoryType: TransactionType | null;
  updatedAt: string;
}

export interface SyncPayload {
  v: 1;
  exportedAt: string;
  transactions: SyncTransactionRecord[];
  openingBalance?: SyncOpeningBalance;
  /** Ids removed on the sender. Applied by id only. */
  deletedTransactionIds?: string[];
  /** Full budget list. Omitted by older codes, which leave local budgets alone. */
  budgets?: SyncBudgetRecord[];
}
