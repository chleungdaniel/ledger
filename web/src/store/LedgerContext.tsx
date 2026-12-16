import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  addSyncTombstones,
  deleteBudget,
  deleteCategory,
  deleteTransaction,
  exportBackup,
  importBackup,
  listSyncTombstones,
  loadAllData,
  markSyncTombstonesExported,
  putBudget,
  putCategory,
  putTransaction,
  removeSyncTombstones,
  setOpeningBalance,
  type SyncTombstone,
} from "../db/database";
import type { OpeningBalanceSetting } from "../lib/openingBalance";
import { mergeSyncPayload, type SyncPayload } from "../lib/pwaSync";
import { newId } from "../lib/format";
import type {
  Category,
  LedgerBackup,
  MonthlyBudget,
  Transaction,
  TransactionType,
} from "../types";

interface LedgerState {
  loading: boolean;
  categories: Category[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  openingBalance: OpeningBalanceSetting | null;
  syncTombstones: SyncTombstone[];
  refresh: () => Promise<void>;
  setOpeningBalanceAmount: (amount: number | null) => Promise<void>;
  upsertTransaction: (
    input: Omit<Transaction, "id" | "createdAt" | "updatedAt"> & { id?: string },
  ) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  upsertCategory: (
    input: Omit<Category, "id" | "createdAt"> & { id?: string },
  ) => Promise<void>;
  removeCategory: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
  upsertBudget: (
    input: Omit<MonthlyBudget, "id" | "createdAt"> & { id?: string },
  ) => Promise<void>;
  removeBudget: (id: string) => Promise<void>;
  exportData: () => Promise<LedgerBackup>;
  importData: (backup: LedgerBackup) => Promise<void>;
  markTransactionsPwaExported: (ids: string[]) => Promise<void>;
  removeTransactions: (ids: string[]) => Promise<void>;
  markBudgetsPwaExported: (ids: string[]) => Promise<void>;
  markTombstonesExported: (ids: string[]) => Promise<void>;
  mergePwaSync: (payload: SyncPayload) => Promise<{
    added: number;
    updated: number;
    deleted: number;
    skipped: number;
    budgetsChanged: number;
    addedTransactionIds: string[];
    addedCategoryIds: string[];
  }>;
  undoPwaSyncMerge: (transactionIds: string[], categoryIds: string[]) => Promise<void>;
}

const LedgerContext = createContext<LedgerState | null>(null);

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<MonthlyBudget[]>([]);
  const [openingBalance, setOpeningBalanceState] =
    useState<OpeningBalanceSetting | null>(null);
  const [syncTombstones, setSyncTombstones] = useState<SyncTombstone[]>([]);

  const refresh = useCallback(async () => {
    const [data, tombstones] = await Promise.all([
      loadAllData(),
      listSyncTombstones(),
    ]);
    setCategories(data.categories);
    setTransactions(data.transactions);
    setBudgets(data.budgets);
    setOpeningBalanceState(data.openingBalance);
    setSyncTombstones(tombstones);
    setLoading(false);
  }, []);

  const setOpeningBalanceAmount = useCallback(
    async (amount: number | null) => {
      if (amount === null) {
        await setOpeningBalance(null);
      } else {
        await setOpeningBalance({
          amount,
          updatedAt: new Date().toISOString(),
        });
      }
      await refresh();
    },
    [refresh],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const upsertTransaction = useCallback(
    async (
      input: Omit<Transaction, "id" | "createdAt" | "updatedAt"> & { id?: string },
    ) => {
      const now = new Date().toISOString();
      const existing = input.id
        ? transactions.find((t) => t.id === input.id)
        : undefined;
      const changed =
        !existing ||
        existing.amount !== input.amount ||
        existing.type !== input.type ||
        existing.categoryId !== input.categoryId ||
        existing.date !== input.date ||
        existing.note !== input.note;
      const tx: Transaction = {
        id: input.id ?? newId(),
        amount: input.amount,
        type: input.type,
        categoryId: input.categoryId,
        date: input.date,
        note: input.note,
        createdAt: existing?.createdAt ?? now,
        updatedAt: !existing || changed ? now : existing.updatedAt,
        pwaSyncExportedAt: changed ? undefined : existing?.pwaSyncExportedAt,
      };
      await putTransaction(tx);
      await removeSyncTombstones([tx.id]);
      await refresh();
    },
    [refresh, transactions],
  );

  const removeTransaction = useCallback(
    async (id: string) => {
      await deleteTransaction(id);
      await addSyncTombstones([id]);
      await refresh();
    },
    [refresh],
  );

  const upsertCategory = useCallback(
    async (input: Omit<Category, "id" | "createdAt"> & { id?: string }) => {
      const existing = input.id
        ? categories.find((c) => c.id === input.id)
        : undefined;
      const category: Category = {
        id: input.id ?? newId(),
        name: input.name,
        type: input.type,
        iconName: input.iconName,
        isSeeded: input.isSeeded ?? false,
        sortOrder: input.sortOrder ?? Date.now(),
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      await putCategory(category);
      await refresh();
    },
    [categories, refresh],
  );

  const removeCategory = useCallback(
    async (id: string) => {
      const count = transactions.filter((t) => t.categoryId === id).length;
      if (count > 0) {
        const cat = categories.find((c) => c.id === id);
        return {
          ok: false as const,
          reason: `「${cat?.name ?? "此分類"}」已有 ${count} 筆交易，無法刪除。`,
        };
      }
      await deleteCategory(id);
      const related = budgets.filter((b) => b.categoryId === id);
      for (const b of related) await deleteBudget(b.id);
      await refresh();
      return { ok: true as const };
    },
    [budgets, categories, refresh, transactions],
  );

  const upsertBudget = useCallback(
    async (input: Omit<MonthlyBudget, "id" | "createdAt"> & { id?: string }) => {
      const existing = input.id
        ? budgets.find((b) => b.id === input.id)
        : budgets.find(
            (b) =>
              b.year === input.year &&
              b.month === input.month &&
              b.categoryId === input.categoryId,
          );
      const now = new Date().toISOString();
      const amountChanged = !existing || existing.amount !== input.amount;
      const budget: MonthlyBudget = {
        id: input.id ?? existing?.id ?? newId(),
        year: input.year,
        month: input.month,
        amount: input.amount,
        categoryId: input.categoryId,
        createdAt: existing?.createdAt ?? now,
        updatedAt: amountChanged ? now : (existing?.updatedAt ?? existing?.createdAt ?? now),
        pwaSyncExportedAt: amountChanged ? undefined : existing?.pwaSyncExportedAt,
      };
      await putBudget(budget);
      await refresh();
    },
    [budgets, refresh],
  );

  const removeBudget = useCallback(
    async (id: string) => {
      await deleteBudget(id);
      await refresh();
    },
    [refresh],
  );

  const exportData = useCallback(async () => exportBackup(), []);

  const importData = useCallback(
    async (backup: LedgerBackup) => {
      await importBackup(backup);
      await refresh();
    },
    [refresh],
  );

  const markTransactionsPwaExported = useCallback(
    async (ids: string[]) => {
      const stamp = new Date().toISOString();
      const idSet = new Set(ids);
      for (const tx of transactions) {
        if (!idSet.has(tx.id)) continue;
        await putTransaction({ ...tx, pwaSyncExportedAt: stamp });
      }
      await refresh();
    },
    [refresh, transactions],
  );

  const markBudgetsPwaExported = useCallback(
    async (ids: string[]) => {
      const stamp = new Date().toISOString();
      const idSet = new Set(ids);
      for (const budget of budgets) {
        if (!idSet.has(budget.id)) continue;
        await putBudget({ ...budget, pwaSyncExportedAt: stamp });
      }
      await refresh();
    },
    [budgets, refresh],
  );

  const markTombstonesExported = useCallback(
    async (ids: string[]) => {
      await markSyncTombstonesExported(ids);
      await refresh();
    },
    [refresh],
  );

  const removeTransactions = useCallback(
    async (ids: string[]) => {
      for (const id of ids) {
        await deleteTransaction(id);
      }
      await refresh();
    },
    [refresh],
  );

  const mergePwaSync = useCallback(
    async (payload: SyncPayload) => {
      const result = mergeSyncPayload(
        categories,
        transactions,
        payload,
        openingBalance,
        budgets,
      );
      const oldCatIds = new Set(categories.map((c) => c.id));
      const oldTxById = new Map(transactions.map((t) => [t.id, t]));
      const addedCategoryIds: string[] = [];
      const addedTransactionIds: string[] = [];
      for (const c of result.categories) {
        if (!oldCatIds.has(c.id)) {
          await putCategory(c);
          addedCategoryIds.push(c.id);
        }
      }
      for (const t of result.transactions) {
        const previous = oldTxById.get(t.id);
        if (!previous) {
          await putTransaction(t);
          addedTransactionIds.push(t.id);
          continue;
        }
        const changed =
          previous.amount !== t.amount ||
          previous.type !== t.type ||
          previous.categoryId !== t.categoryId ||
          previous.date !== t.date ||
          previous.note !== t.note ||
          previous.updatedAt !== t.updatedAt;
        if (changed) {
          await putTransaction({
            ...t,
            pwaSyncExportedAt: new Date().toISOString(),
          });
        }
      }
      const keptIds = new Set(result.transactions.map((t) => t.id));
      for (const previous of transactions) {
        if (!keptIds.has(previous.id)) await deleteTransaction(previous.id);
      }
      const oldBudgetById = new Map(budgets.map((b) => [b.id, b]));
      for (const budget of result.budgets) {
        const previous = oldBudgetById.get(budget.id);
        if (
          !previous ||
          previous.amount !== budget.amount ||
          previous.updatedAt !== budget.updatedAt ||
          previous.categoryId !== budget.categoryId ||
          previous.pwaSyncExportedAt !== budget.pwaSyncExportedAt
        ) {
          await putBudget(budget);
        }
      }
      const mergedOb = result.openingBalance;
      const obChanged =
        mergedOb?.amount !== openingBalance?.amount ||
        mergedOb?.updatedAt !== openingBalance?.updatedAt;
      if (obChanged) {
        await setOpeningBalance(mergedOb);
      }
      await refresh();
      return {
        added: result.added,
        updated: result.updated,
        deleted: result.deleted,
        skipped: result.skipped,
        budgetsChanged: result.budgetsChanged,
        addedTransactionIds,
        addedCategoryIds,
      };
    },
    [budgets, categories, openingBalance, refresh, transactions],
  );

  const undoPwaSyncMerge = useCallback(
    async (transactionIds: string[], categoryIds: string[]) => {
      for (const id of transactionIds) {
        await deleteTransaction(id);
      }
      await refresh();
      const data = await loadAllData();
      for (const id of categoryIds) {
        const inUse = data.transactions.some((t) => t.categoryId === id);
        if (!inUse) await deleteCategory(id);
      }
      await refresh();
    },
    [refresh],
  );

  const value = useMemo(
    () => ({
      loading,
      categories,
      transactions,
      budgets,
      openingBalance,
      syncTombstones,
      refresh,
      setOpeningBalanceAmount,
      upsertTransaction,
      removeTransaction,
      upsertCategory,
      removeCategory,
      upsertBudget,
      removeBudget,
      exportData,
      importData,
      markTransactionsPwaExported,
      markBudgetsPwaExported,
      markTombstonesExported,
      removeTransactions,
      mergePwaSync,
      undoPwaSyncMerge,
    }),
    [
      loading,
      categories,
      transactions,
      budgets,
      openingBalance,
      syncTombstones,
      refresh,
      setOpeningBalanceAmount,
      upsertTransaction,
      removeTransaction,
      upsertCategory,
      removeCategory,
      upsertBudget,
      removeBudget,
      exportData,
      importData,
      markTransactionsPwaExported,
      markBudgetsPwaExported,
      markTombstonesExported,
      removeTransactions,
      mergePwaSync,
      undoPwaSyncMerge,
    ],
  );

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  );
}

export function useLedger(): LedgerState {
  const ctx = useContext(LedgerContext);
  if (!ctx) throw new Error("useLedger must be used within LedgerProvider");
  return ctx;
}

export type { TransactionType };
