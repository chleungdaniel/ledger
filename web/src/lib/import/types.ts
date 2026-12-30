import type { TransactionType } from "../../types";

export interface ImportCandidate {
  id: string;
  merchant: string;
  amount: number;
  currency: string;
  originalAmount?: number;
  originalCurrency?: string;
  type: TransactionType;
  date: string;
  note: string;
  categoryId: string | null;
  selected: boolean;
  isDuplicate: boolean;
  /** Set when matched to ledger or an earlier row in the same import batch. */
  duplicateSource?: "ledger" | "batch";
  /** OCR amount unreadable — row shown unchecked for manual fix. */
  amountInvalid?: boolean;
  parseWarning?: string;
  /** Octopus app monthly summary dedup key (YYYY-MM:category). */
  octopusMonthlyKey?: string;
  /** Update existing monthly summary row when totals change. */
  replaceTransactionId?: string;
}

export interface FxRates {
  TWD: number;
  USD: number;
}

export const DEFAULT_FX_RATES: FxRates = {
  TWD: 0.25,
  USD: 7.8,
};
