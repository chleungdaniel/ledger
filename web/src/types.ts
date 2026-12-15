import type { FxRates } from "./lib/import/types";
import type { OpeningBalanceSetting } from "./lib/openingBalance";

export type TransactionType = "expense" | "income";

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  iconName: string;
  isSeeded: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface Transaction {
  id: string;
  amount: number;
  type: TransactionType;
  categoryId: string;
  date: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  /** Set after copying a sync code to the other PWA context (Safari vs home screen). */
  pwaSyncExportedAt?: string;
}

export interface MonthlyBudget {
  id: string;
  year: number;
  month: number;
  amount: number;
  categoryId: string | null;
  createdAt: string;
}

export interface LedgerBackup {
  version: 1;
  exportedAt: string;
  categories: Category[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  /** Present in backups from v4.1+; omitted in older files. */
  openingBalance?: OpeningBalanceSetting | null;
  /** Screenshot import FX rates (localStorage); optional for backward compatibility. */
  fxRates?: FxRates;
}

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  expense: "支出",
  income: "收入",
};
