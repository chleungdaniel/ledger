import { describe, expect, it } from "vitest";
import {
  backupCounts,
  parseLedgerBackupJson,
} from "./backup";

const minimalLegacy = {
  version: 1,
  exportedAt: "2026-01-01T00:00:00.000Z",
  categories: [{ id: "c1" }],
  transactions: [{ id: "t1" }, { id: "t2" }],
};

describe("parseLedgerBackupJson", () => {
  it("accepts legacy backups without budgets, openingBalance, or fxRates", () => {
    const parsed = parseLedgerBackupJson(JSON.stringify(minimalLegacy));
    expect(parsed.budgets).toEqual([]);
    expect(parsed.openingBalance).toBeUndefined();
    expect(parsed.fxRates).toBeUndefined();
    expect(parsed.transactions).toHaveLength(2);
  });

  it("reads openingBalance and fxRates when present", () => {
    const parsed = parseLedgerBackupJson(
      JSON.stringify({
        ...minimalLegacy,
        budgets: [],
        openingBalance: { amount: 1000, updatedAt: "2026-02-01T00:00:00.000Z" },
        fxRates: { TWD: 0.26, USD: 7.9 },
      }),
    );
    expect(parsed.openingBalance?.amount).toBe(1000);
    expect(parsed.fxRates?.TWD).toBe(0.26);
  });

  it("rejects invalid version", () => {
    expect(() =>
      parseLedgerBackupJson(JSON.stringify({ ...minimalLegacy, version: 2 })),
    ).toThrow("invalid_version");
  });
});

describe("backupCounts", () => {
  it("counts arrays", () => {
    expect(
      backupCounts({
        categories: [{}, {}] as never,
        transactions: [{}] as never,
        budgets: [] as never,
      }),
    ).toEqual({ categories: 2, transactions: 1, budgets: 0 });
  });
});