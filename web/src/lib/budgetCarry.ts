import type { MonthlyBudget } from "../types";

export function previousYearMonth(
  year: number,
  month: number,
): { year: number; month: number } {
  if (month <= 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

export function budgetsInMonth(
  budgets: MonthlyBudget[],
  year: number,
  month: number,
): MonthlyBudget[] {
  return budgets.filter((b) => b.year === year && b.month === month);
}

/** True when copying would replace budgets already stored for the target month. */
export function budgetCarryReplacesExisting(
  budgets: MonthlyBudget[],
  year: number,
  month: number,
): boolean {
  return budgetsInMonth(budgets, year, month).length > 0;
}
