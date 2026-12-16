import { describe, expect, it } from "vitest";
import { openingBalanceAfterBackupImport } from "./backup";
import type { LedgerBackup } from "../types";
import type { OpeningBalanceSetting } from "./openingBalance";

const local: OpeningBalanceSetting = {
  amount: 1000,
  updatedAt: "2026-03-01T00:00:00.000Z",
};

function backup(openingBalance: LedgerBackup["openingBalance"] | undefined): LedgerBackup {
  const row: LedgerBackup = {
    version: 1,
    exportedAt: "2026-04-01T00:00:00.000Z",
    categories: [],
    transactions: [],
    budgets: [],
  };
  if (openingBalance !== undefined) row.openingBalance = openingBalance;
  return row;
}

describe("openingBalanceAfterBackupImport", () => {
  it("exports include the field, and a present value replaces the local one", () => {
    const file = backup({ amount: 95232.4, updatedAt: "2026-02-01T00:00:00.000Z" });
    expect(Object.prototype.hasOwnProperty.call(file, "openingBalance")).toBe(true);
    expect(openingBalanceAfterBackupImport(local, file)).toEqual({
      amount: 95232.4,
      updatedAt: "2026-02-01T00:00:00.000Z",
    });
  });

  it("keeps the local value when an old file omits openingBalance", () => {
    const file = backup(undefined);
    expect(Object.prototype.hasOwnProperty.call(file, "openingBalance")).toBe(false);
    expect(openingBalanceAfterBackupImport(local, file)).toEqual(local);
    expect(openingBalanceAfterBackupImport(null, file)).toBeNull();
  });

  it("clears the local value when the file explicitly has null", () => {
    expect(openingBalanceAfterBackupImport(local, backup(null))).toBeNull();
  });

  it("ignores an invalid openingBalance object", () => {
    const file = backup({ amount: Number.NaN, updatedAt: "" });
    expect(openingBalanceAfterBackupImport(local, file)).toEqual(local);
  });
});
