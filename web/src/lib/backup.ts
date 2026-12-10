import type { FxRates } from "./import/types";
import type { OpeningBalanceSetting } from "./openingBalance";
import type { LedgerBackup } from "../types";

export type ParsedLedgerBackup = LedgerBackup & {
  openingBalance?: OpeningBalanceSetting | null;
  fxRates?: FxRates;
};

export function parseLedgerBackupJson(text: string): ParsedLedgerBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("invalid_json");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("invalid_shape");
  }
  const record = parsed as Record<string, unknown>;
  if (record.version !== 1) {
    throw new Error("invalid_version");
  }
  if (!Array.isArray(record.categories) || !Array.isArray(record.transactions)) {
    throw new Error("invalid_shape");
  }

  const budgets = Array.isArray(record.budgets) ? record.budgets : [];

  return {
    version: 1,
    exportedAt:
      typeof record.exportedAt === "string"
        ? record.exportedAt
        : new Date().toISOString(),
    categories: record.categories as ParsedLedgerBackup["categories"],
    transactions: record.transactions as ParsedLedgerBackup["transactions"],
    budgets: budgets as ParsedLedgerBackup["budgets"],
    openingBalance: normalizeOpeningBalance(record.openingBalance),
    fxRates: normalizeFxRates(record.fxRates),
  };
}

function normalizeOpeningBalance(
  raw: unknown,
): OpeningBalanceSetting | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (!raw || typeof raw !== "object") return undefined;
  const ob = raw as Record<string, unknown>;
  if (typeof ob.amount !== "number" || !Number.isFinite(ob.amount)) {
    return undefined;
  }
  if (typeof ob.updatedAt !== "string" || !ob.updatedAt) return undefined;
  return { amount: ob.amount, updatedAt: ob.updatedAt };
}

function normalizeFxRates(raw: unknown): FxRates | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const fx = raw as Record<string, unknown>;
  const next: Partial<FxRates> = {};
  if (typeof fx.TWD === "number" && Number.isFinite(fx.TWD)) next.TWD = fx.TWD;
  if (typeof fx.USD === "number" && Number.isFinite(fx.USD)) next.USD = fx.USD;
  if (Object.keys(next).length === 0) return undefined;
  return next as FxRates;
}

export interface BackupCounts {
  categories: number;
  transactions: number;
  budgets: number;
}

export function backupCounts(backup: Pick<LedgerBackup, "categories" | "transactions" | "budgets">): BackupCounts {
  return {
    categories: backup.categories.length,
    transactions: backup.transactions.length,
    budgets: backup.budgets.length,
  };
}

export function downloadJsonBackup(
  data: LedgerBackup,
  filenamePrefix = "記帳備份",
): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}