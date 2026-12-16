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
  /** Newer value wins when a sync code carries this budget. */
  updatedAt?: string;
  /** Set after this budget was included in a copied sync code. */
  pwaSyncExportedAt?: string;
}

export interface BackupOpeningBalance {
  amount: number;
  updatedAt: string;
}

export interface LedgerBackup {
  version: 1;
  exportedAt: string;
  categories: Category[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  /**
   * Omitted by backups exported before this field existed.
   * Null means the export had no opening balance.
   */
  openingBalance?: BackupOpeningBalance | null;
}

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  expense: "支出",
  income: "收入",
};
