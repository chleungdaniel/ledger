import { describe, expect, it } from "vitest";
import { filterTransactionsByQuery } from "./homeSearch";
import type { Category, Transaction } from "../types";

const food: Category = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "飲食",
  type: "expense",
  iconName: "fork-knife",
  isSeeded: true,
  sortOrder: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
};

function tx(partial: Partial<Transaction> & Pick<Transaction, "id" | "note" | "amount">): Transaction {
  return {
    type: "expense",
    categoryId: food.id,
    date: "2026-03-01T12:00:00.000Z",
    createdAt: "2026-03-01T12:00:00.000Z",
    updatedAt: "2026-03-01T12:00:00.000Z",
    ...partial,
  };
}

const coffee = tx({
  id: "22222222-2222-4222-8222-222222222222",
  note: "Coffee",
  amount: 42,
});
const twin = tx({
  id: "33333333-3333-4333-8333-333333333333",
  note: "Coffee",
  amount: 42,
});
const rail = tx({
  id: "44444444-4444-4444-8444-444444444444",
  note: "鐵路",
  amount: 7.9,
  categoryId: "missing",
});

describe("filterTransactionsByQuery", () => {
  const rows = [coffee, twin, rail];

  it("returns the scope unchanged when the query is empty", () => {
    expect(filterTransactionsByQuery(rows, [food], "  ")).toEqual(rows);
  });

  it("matches note, category name, or amount without dropping a twin that also matches", () => {
    expect(filterTransactionsByQuery(rows, [food], "coffee").map((t) => t.id)).toEqual([
      coffee.id,
      twin.id,
    ]);
    expect(filterTransactionsByQuery(rows, [food], "飲食").map((t) => t.id)).toEqual([
      coffee.id,
      twin.id,
    ]);
    expect(filterTransactionsByQuery(rows, [food], "7.9").map((t) => t.id)).toEqual([rail.id]);
  });

  it("returns no rows when nothing matches", () => {
    expect(filterTransactionsByQuery(rows, [food], "不存在")).toEqual([]);
  });
});
