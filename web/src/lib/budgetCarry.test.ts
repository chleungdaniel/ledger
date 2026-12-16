import { describe, expect, it } from "vitest";
import { budgetCarryReplacesExisting, budgetsInMonth, previousYearMonth } from "./budgetCarry";
import type { MonthlyBudget } from "../types";

function budget(year: number, month: number, amount: number, categoryId: string | null): MonthlyBudget {
  return {
    id: `${year}-${month}-${categoryId ?? "total"}`,
    year,
    month,
    amount,
    categoryId,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("budget carry forward", () => {
  it("steps back one month, including January to December", () => {
    expect(previousYearMonth(2026, 4)).toEqual({ year: 2026, month: 3 });
    expect(previousYearMonth(2026, 1)).toEqual({ year: 2025, month: 12 });
  });

  it("asks before replace only when the target month already has a budget", () => {
    const rows = [budget(2026, 3, 100, null), budget(2026, 3, 40, "food")];
    expect(budgetsInMonth(rows, 2026, 3)).toHaveLength(2);
    expect(budgetCarryReplacesExisting(rows, 2026, 4)).toBe(false);
    expect(budgetCarryReplacesExisting(rows, 2026, 3)).toBe(true);
  });
});
