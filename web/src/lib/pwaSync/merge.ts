import {
  mergeOpeningBalanceByUpdatedAt,
  type OpeningBalanceSetting,
} from "../openingBalance";
import { newId } from "../format";
import type { Category, MonthlyBudget, Transaction } from "../../types";
import type { SyncBudgetRecord, SyncPayload, SyncTransactionRecord } from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidTransactionId(id: string): boolean {
  return UUID_RE.test(id);
}

function findCategory(
  categories: Category[],
  name: string,
  type: Category["type"],
): Category | undefined {
  return categories.find((c) => c.name === name && c.type === type);
}

function defaultIconForType(type: Category["type"]): string {
  return type === "income" ? "plus" : "other";
}

export interface MergeSyncResult {
  categories: Category[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  openingBalance: OpeningBalanceSetting | null;
  added: number;
  updated: number;
  deleted: number;
  skipped: number;
  budgetsChanged: number;
}

export function isNewerTimestamp(
  incoming: string | undefined,
  current: string | undefined,
): boolean {
  if (!incoming) return false;
  const next = Date.parse(incoming);
  if (!Number.isFinite(next)) return false;
  if (!current) return true;
  const prev = Date.parse(current);
  if (!Number.isFinite(prev)) return true;
  return next > prev;
}

function budgetKey(year: number, month: number, categoryId: string | null): string {
  return `${year}-${month}-${categoryId ?? ""}`;
}

function ensureCategory(
  categories: Category[],
  name: string,
  type: Category["type"],
): Category {
  const found = findCategory(categories, name, type);
  if (found) return found;
  const now = new Date().toISOString();
  const category: Category = {
    id: newId(),
    name,
    type,
    iconName: defaultIconForType(type),
    isSeeded: false,
    sortOrder: Date.now(),
    createdAt: now,
  };
  categories.push(category);
  return category;
}

export function mergeBudgetsByUpdatedAt(
  categories: Category[],
  localBudgets: MonthlyBudget[],
  remote: SyncBudgetRecord[] | undefined,
): { categories: Category[]; budgets: MonthlyBudget[]; changed: number } {
  if (!remote) {
    return { categories, budgets: localBudgets, changed: 0 };
  }

  const nextCategories = categories;
  const nextBudgets = [...localBudgets];
  let changed = 0;

  for (const row of remote) {
    if (!Number.isFinite(row.amount) || row.amount <= 0) continue;
    if (!Number.isInteger(row.year) || row.month < 1 || row.month > 12) continue;

    let categoryId: string | null = null;
    if (row.categoryName) {
      const type = row.categoryType ?? "expense";
      categoryId = ensureCategory(nextCategories, row.categoryName, type).id;
    }

    const key = budgetKey(row.year, row.month, categoryId);
    const index = nextBudgets.findIndex(
      (b) => budgetKey(b.year, b.month, b.categoryId) === key,
    );
    const remoteAt = row.updatedAt;

    if (index === -1) {
      const now = new Date().toISOString();
      nextBudgets.push({
        id: newId(),
        year: row.year,
        month: row.month,
        amount: row.amount,
        categoryId,
        createdAt: remoteAt || now,
        updatedAt: remoteAt || now,
        pwaSyncExportedAt: remoteAt || now,
      });
      changed++;
      continue;
    }

    const current = nextBudgets[index];
    if (!isNewerTimestamp(remoteAt, current.updatedAt ?? current.createdAt)) {
      continue;
    }
    nextBudgets[index] = {
      ...current,
      amount: row.amount,
      updatedAt: remoteAt,
      pwaSyncExportedAt: current.pwaSyncExportedAt ?? remoteAt,
    };
    changed++;
  }

  return { categories: nextCategories, budgets: nextBudgets, changed };
}

export function mergeSyncPayload(
  categories: Category[],
  transactions: Transaction[],
  payload: SyncPayload,
  localOpeningBalance: OpeningBalanceSetting | null = null,
  localBudgets: MonthlyBudget[] = [],
): MergeSyncResult {
  const nextCategories = [...categories];
  const nextTransactions = [...transactions];
  // Identity is the transaction id, which sync preserves. Two real expenses can
  // share a calendar day and amount (and often an empty note); matching those
  // fields dropped the second one and reported that nothing had changed.
  // An id already stored is skipped unless the incoming row is newer.
  const byId = new Map(nextTransactions.map((t) => [t.id, t]));
  const tombstones = new Set(
    (payload.deletedTransactionIds ?? []).filter((id) => isValidTransactionId(id)),
  );

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of payload.transactions) {
    if (!isValidTransactionId(row.id)) {
      skipped++;
      continue;
    }
    if (tombstones.has(row.id)) {
      continue;
    }

    const existing = byId.get(row.id);
    const category = ensureCategory(nextCategories, row.categoryName, row.categoryType);

    if (existing) {
      if (!isNewerTimestamp(row.updatedAt, existing.updatedAt)) {
        skipped++;
        continue;
      }
      const next: Transaction = {
        ...existing,
        amount: row.amount,
        type: row.type,
        categoryId: category.id,
        date: row.date,
        note: row.note ?? "",
        updatedAt: row.updatedAt,
      };
      const index = nextTransactions.findIndex((t) => t.id === row.id);
      nextTransactions[index] = next;
      byId.set(row.id, next);
      updated++;
      continue;
    }

    const now = new Date().toISOString();
    const tx: Transaction = {
      id: row.id,
      amount: row.amount,
      type: row.type,
      categoryId: category.id,
      date: row.date,
      note: row.note ?? "",
      createdAt: row.createdAt || now,
      updatedAt: row.updatedAt || row.createdAt || now,
    };
    nextTransactions.push(tx);
    byId.set(tx.id, tx);
    added++;
  }

  let deleted = 0;
  const remaining = nextTransactions.filter((t) => {
    if (!tombstones.has(t.id)) return true;
    deleted++;
    return false;
  });

  remaining.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );

  const budgetMerge = mergeBudgetsByUpdatedAt(
    nextCategories,
    localBudgets,
    payload.budgets,
  );

  const openingBalance = mergeOpeningBalanceByUpdatedAt(
    localOpeningBalance,
    payload.openingBalance,
  );

  return {
    categories: budgetMerge.categories,
    transactions: remaining,
    budgets: budgetMerge.budgets,
    openingBalance,
    added,
    updated,
    deleted,
    skipped,
    budgetsChanged: budgetMerge.changed,
  };
}

export function recordsFromTransactions(
  transactions: Transaction[],
  categories: Category[],
  ids: string[],
): SyncTransactionRecord[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const idSet = new Set(ids);
  return transactions
    .filter((t) => idSet.has(t.id))
    .map((t) => {
      const cat = catMap.get(t.categoryId);
      return {
        id: t.id,
        amount: t.amount,
        type: t.type,
        categoryName: cat?.name ?? "其他",
        categoryType: cat?.type ?? t.type,
        date: t.date,
        note: t.note,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      };
    });
}

export function budgetRecordsFromBudgets(
  budgets: MonthlyBudget[],
  categories: Category[],
): SyncBudgetRecord[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  return budgets.map((b) => {
    const cat = b.categoryId ? catMap.get(b.categoryId) : undefined;
    return {
      year: b.year,
      month: b.month,
      amount: b.amount,
      categoryName: b.categoryId ? (cat?.name ?? "其他") : null,
      categoryType: b.categoryId ? (cat?.type ?? "expense") : null,
      updatedAt: b.updatedAt ?? b.createdAt,
    };
  });
}

export function previewSyncPayload(payload: SyncPayload): {
  count: number;
  totalExpense: number;
  totalIncome: number;
} {
  let totalExpense = 0;
  let totalIncome = 0;
  for (const t of payload.transactions) {
    if (t.type === "expense") totalExpense += t.amount;
    else totalIncome += t.amount;
  }
  return { count: payload.transactions.length, totalExpense, totalIncome };
}
