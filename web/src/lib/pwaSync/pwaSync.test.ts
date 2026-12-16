import { describe, expect, it } from "vitest";
import { decodeSyncCode, encodeSyncCode, type GzipFn, type GunzipFn } from "./codec";

/** Identity codec for unit tests (browser e2e covers real gzip). */
const testGzip: GzipFn = (json) => new TextEncoder().encode(json);
const testGunzip: GunzipFn = (bytes) => new TextDecoder().decode(bytes);
import { buildSyncPayload } from "./index";
import { mergeSyncPayload, recordsFromTransactions } from "./merge";
import type { SyncPayload } from "./types";
import type { Category, MonthlyBudget, Transaction } from "../../types";

const sampleCategories: Category[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "飲食",
    type: "expense",
    iconName: "fork-knife",
    isSeeded: true,
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

const sampleTx: Transaction = {
  id: "22222222-2222-4222-8222-222222222222",
  amount: 42,
  type: "expense",
  categoryId: sampleCategories[0].id,
  date: "2026-03-01T12:00:00.000Z",
  note: "Coffee",
  createdAt: "2026-03-01T12:00:00.000Z",
  updatedAt: "2026-03-01T12:00:00.000Z",
};

function payloadFromTx(tx: Transaction): SyncPayload {
  return {
    v: 1,
    exportedAt: "2026-03-02T00:00:00.000Z",
    transactions: recordsFromTransactions([tx], sampleCategories, [tx.id]),
  };
}

describe("pwaSync codec", () => {
  it("round-trips gzip base64 payload", () => {
    const payload = payloadFromTx(sampleTx);
    const code = encodeSyncCode(payload, testGzip);
    expect(code.startsWith("LEDGERSYNC1:")).toBe(true);
    const decoded = decodeSyncCode(code, testGunzip);
    expect(decoded.transactions[0].id).toBe(sampleTx.id);
    expect(decoded.transactions[0].amount).toBe(42);
  });
});

describe("pwaSync merge", () => {
  it("adds new transactions and maps categories", () => {
    const payload = payloadFromTx(sampleTx);
    const result = mergeSyncPayload([], [], payload);
    expect(result.added).toBe(1);
    expect(result.transactions).toHaveLength(1);
    expect(result.categories).toHaveLength(1);
    expect(result.categories[0].name).toBe("飲食");
  });

  it("skips a record that was already synced", () => {
    const payload = payloadFromTx(sampleTx);
    const first = mergeSyncPayload(sampleCategories, [sampleTx], payload);
    expect(first.added).toBe(0);
    expect(first.skipped).toBe(1);
    expect(first.transactions).toHaveLength(1);
    expect(first.transactions[0].id).toBe(sampleTx.id);
  });

  it("keeps two same-amount same-day expenses", () => {
    const second: Transaction = {
      ...sampleTx,
      id: "33333333-3333-4333-8333-333333333333",
      createdAt: "2026-03-01T18:05:00.000Z",
      updatedAt: "2026-03-01T18:05:00.000Z",
    };
    expect(second.id).not.toBe(sampleTx.id);
    expect(second.amount).toBe(sampleTx.amount);
    expect(second.note).toBe(sampleTx.note);
    expect(second.date.slice(0, 10)).toBe(sampleTx.date.slice(0, 10));
    const payload: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-02T00:00:00.000Z",
      transactions: recordsFromTransactions(
        [sampleTx, second],
        sampleCategories,
        [sampleTx.id, second.id],
      ),
    };

    const intoEmpty = mergeSyncPayload([], [], payload);
    expect(intoEmpty.added).toBe(2);
    expect(intoEmpty.skipped).toBe(0);
    expect(intoEmpty.transactions.map((t) => t.id).sort()).toEqual(
      [sampleTx.id, second.id].sort(),
    );

    const besideExisting = mergeSyncPayload(sampleCategories, [sampleTx], payload);
    expect(besideExisting.added).toBe(1);
    expect(besideExisting.skipped).toBe(1);
    expect(besideExisting.transactions).toHaveLength(2);
    expect(besideExisting.transactions.map((t) => t.amount)).toEqual([42, 42]);
  });

  it("imports payloads without openingBalance (backward compatible)", () => {
    const payload = payloadFromTx(sampleTx);
    const result = mergeSyncPayload([], [], payload, null);
    expect(result.openingBalance).toBeNull();
    expect(result.added).toBe(1);
  });

  it("merges openingBalance by updatedAt", () => {
    const payload: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-02T00:00:00.000Z",
      transactions: [],
      openingBalance: {
        amount: 500,
        updatedAt: "2026-03-10T00:00:00.000Z",
      },
    };
    const local = { amount: 100, updatedAt: "2026-03-01T00:00:00.000Z" };
    const result = mergeSyncPayload([], [], payload, local);
    expect(result.openingBalance?.amount).toBe(500);
  });

  it("round-trips openingBalance in sync code", () => {
    const payload: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-02T00:00:00.000Z",
      transactions: [],
      openingBalance: { amount: 95232.4, updatedAt: "2026-03-01T00:00:00.000Z" },
    };
    const code = encodeSyncCode(payload, testGzip);
    const decoded = decodeSyncCode(code, testGunzip);
    expect(decoded.openingBalance?.amount).toBe(95232.4);
  });

  it("replaces an existing id when updatedAt is newer and keeps the same-day twin", () => {
    const transport: Category = {
      ...sampleCategories[0],
      id: "44444444-4444-4444-8444-444444444444",
      name: "交通",
    };
    const twin: Transaction = {
      ...sampleTx,
      id: "33333333-3333-4333-8333-333333333333",
      note: "Coffee",
    };
    const edited: Transaction = {
      ...sampleTx,
      amount: 99,
      note: "Tea",
      type: "expense",
      categoryId: transport.id,
      date: "2026-03-04T08:00:00.000Z",
      updatedAt: "2026-03-05T00:00:00.000Z",
    };
    const payload: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-06T00:00:00.000Z",
      transactions: recordsFromTransactions(
        [edited],
        [...sampleCategories, transport],
        [edited.id],
      ),
    };
    const result = mergeSyncPayload(sampleCategories, [sampleTx, twin], payload);
    expect(result.updated).toBe(1);
    expect(result.added).toBe(0);
    expect(result.deleted).toBe(0);
    expect(result.transactions).toHaveLength(2);
    const updated = result.transactions.find((t) => t.id === sampleTx.id);
    expect(updated?.amount).toBe(99);
    expect(updated?.note).toBe("Tea");
    expect(updated?.date).toBe("2026-03-04T08:00:00.000Z");
    const kept = result.transactions.find((t) => t.id === twin.id);
    expect(kept?.amount).toBe(42);
    expect(kept?.note).toBe("Coffee");
  });

  it("does not replace an id when updatedAt is older", () => {
    const older: Transaction = {
      ...sampleTx,
      amount: 1,
      updatedAt: "2026-02-01T00:00:00.000Z",
    };
    const result = mergeSyncPayload(sampleCategories, [sampleTx], payloadFromTx(older));
    expect(result.updated).toBe(0);
    expect(result.skipped).toBe(1);
    expect(result.transactions[0].amount).toBe(42);
  });

  it("deletes only the tombstoned id", () => {
    const twin: Transaction = {
      ...sampleTx,
      id: "33333333-3333-4333-8333-333333333333",
    };
    const payload: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-06T00:00:00.000Z",
      transactions: [],
      deletedTransactionIds: [sampleTx.id],
    };
    const result = mergeSyncPayload(sampleCategories, [sampleTx, twin], payload);
    expect(result.deleted).toBe(1);
    expect(result.transactions.map((t) => t.id)).toEqual([twin.id]);
    expect(result.transactions[0].amount).toBe(sampleTx.amount);
  });

  it("imports an old code that has no tombstones or budgets", () => {
    const twin: Transaction = {
      ...sampleTx,
      id: "33333333-3333-4333-8333-333333333333",
    };
    const legacy: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-02T00:00:00.000Z",
      transactions: recordsFromTransactions([sampleTx], sampleCategories, [sampleTx.id]),
    };
    const code = encodeSyncCode(legacy, testGzip);
    const decoded = decodeSyncCode(code, testGunzip);
    expect(decoded.deletedTransactionIds).toBeUndefined();
    expect(decoded.budgets).toBeUndefined();
    const localBudget: MonthlyBudget = {
      id: "55555555-5555-4555-8555-555555555555",
      year: 2026,
      month: 3,
      amount: 100,
      categoryId: null,
      createdAt: "2026-03-01T00:00:00.000Z",
      updatedAt: "2026-03-01T00:00:00.000Z",
    };
    const result = mergeSyncPayload(
      sampleCategories,
      [sampleTx, twin],
      decoded,
      null,
      [localBudget],
    );
    expect(result.added).toBe(0);
    expect(result.skipped).toBe(1);
    expect(result.deleted).toBe(0);
    expect(result.transactions).toHaveLength(2);
    expect(result.budgets).toEqual([localBudget]);
    expect(result.budgetsChanged).toBe(0);
  });

  it("keeps the newer budget and adds a missing one", () => {
    const localTotal: MonthlyBudget = {
      id: "55555555-5555-4555-8555-555555555555",
      year: 2026,
      month: 3,
      amount: 100,
      categoryId: null,
      createdAt: "2026-03-01T00:00:00.000Z",
      updatedAt: "2026-03-08T00:00:00.000Z",
    };
    const olderPayload: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-02T00:00:00.000Z",
      transactions: [],
      budgets: [
        {
          year: 2026,
          month: 3,
          amount: 50,
          categoryName: null,
          categoryType: null,
          updatedAt: "2026-03-01T00:00:00.000Z",
        },
      ],
    };
    const kept = mergeSyncPayload([], [], olderPayload, null, [localTotal]);
    expect(kept.budgetsChanged).toBe(0);
    expect(kept.budgets[0].amount).toBe(100);

    const newerPayload: SyncPayload = {
      v: 1,
      exportedAt: "2026-03-12T00:00:00.000Z",
      transactions: [],
      budgets: [
        {
          year: 2026,
          month: 3,
          amount: 200,
          categoryName: null,
          categoryType: null,
          updatedAt: "2026-03-11T00:00:00.000Z",
        },
        {
          year: 2026,
          month: 3,
          amount: 80,
          categoryName: "飲食",
          categoryType: "expense",
          updatedAt: "2026-03-11T00:00:00.000Z",
        },
      ],
    };
    const merged = mergeSyncPayload(sampleCategories, [], newerPayload, null, [localTotal]);
    expect(merged.budgetsChanged).toBe(2);
    const total = merged.budgets.find((b) => b.categoryId === null);
    expect(total?.amount).toBe(200);
    const food = merged.budgets.find((b) => b.categoryId !== null);
    expect(food?.amount).toBe(80);
    expect(merged.categories.some((c) => c.name === "飲食")).toBe(true);
  });

  it("round-trips tombstones and budgets in a sync code", () => {
    const payload = buildSyncPayload(
      [sampleTx],
      sampleCategories,
      [sampleTx],
      null,
      {
        deletedTransactionIds: ["33333333-3333-4333-8333-333333333333"],
        budgets: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            year: 2026,
            month: 3,
            amount: 200,
            categoryId: sampleCategories[0].id,
            createdAt: "2026-03-01T00:00:00.000Z",
            updatedAt: "2026-03-11T00:00:00.000Z",
          },
        ],
      },
    );
    const decoded = decodeSyncCode(encodeSyncCode(payload, testGzip), testGunzip);
    expect(decoded.deletedTransactionIds).toEqual([
      "33333333-3333-4333-8333-333333333333",
    ]);
    expect(decoded.budgets?.[0].categoryName).toBe("飲食");
    expect(decoded.budgets?.[0].amount).toBe(200);
    expect(decoded.transactions[0].id).toBe(sampleTx.id);
  });
});
