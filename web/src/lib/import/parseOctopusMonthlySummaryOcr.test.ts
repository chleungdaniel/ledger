import { describe, expect, it } from "vitest";
import { createSeedCategories } from "../../data/seed";
import { newId } from "../format";
import type { Transaction } from "../../types";
import { markOctopusMonthlySummaryDuplicates } from "./octopusMonthlyDuplicates";
import {
  isLikelyOctopusMonthlySummaryOcrText,
  OCTOPUS_MONTHLY_SUMMARY_OCR,
  OCTOPUS_MONTHLY_SUMMARY_OCR_CLEAN,
  parseOctopusMonthlySummaryOcrText,
  octopusMonthlySummaryNote,
} from "./parseOctopusMonthlySummaryOcr";
import { parseScreenshotOcrText } from "./parseScreenshotOcr";
import { WALLET_OCTOPUS_SCREENSHOT_C_OCR } from "./parseWalletOcr";

const CATEGORIES = createSeedCategories();
const REF = new Date("2026-12-30T12:00:00+08:00");

describe("Octopus monthly category summary", () => {
  it("detects monthly summary layout (real OCR fixture)", () => {
    expect(isLikelyOctopusMonthlySummaryOcrText(OCTOPUS_MONTHLY_SUMMARY_OCR)).toBe(true);
    expect(isLikelyOctopusMonthlySummaryOcrText(WALLET_OCTOPUS_SCREENSHOT_C_OCR)).toBe(false);
  });

  it("parses clean fixture into category expense rows + top-up", () => {
    const rows = parseOctopusMonthlySummaryOcrText(
      OCTOPUS_MONTHLY_SUMMARY_OCR_CLEAN,
      REF,
      CATEGORIES,
    );
    const expenseMerchants = rows.filter((r) => r.type === "expense").map((r) => r.merchant);
    expect(expenseMerchants).toEqual([
      "八達通月結·交通",
      "八達通月結·飲食",
      "八達通月結·其他",
    ]);
    expect(rows.find((r) => r.merchant.includes("增值"))?.selected).toBe(false);
    expect(rows.find((r) => r.merchant.includes("增值"))?.type).toBe("income");
    expect(rows.some((r) => r.merchant.includes("網上"))).toBe(false);

    const transport = rows.find((r) => r.note.includes("交通"))!;
    expect(transport.amount).toBe(1511.7);
    expect(transport.date).toContain("2026-12-29");
    expect(CATEGORIES.find((c) => c.id === transport.categoryId)?.name).toBe("交通");
  });

  it("parses noisy real OCR fixture", () => {
    const rows = parseOctopusMonthlySummaryOcrText(OCTOPUS_MONTHLY_SUMMARY_OCR, REF, CATEGORIES);
    expect(rows.filter((r) => r.type === "expense")).toHaveLength(3);
    expect(rows.find((r) => r.amount === 792)?.note).toBe(octopusMonthlySummaryNote("2026-12", "飲食"));
  });

  it("routes through parseScreenshotOcrText without breaking wallet import", () => {
    const monthly = parseScreenshotOcrText(OCTOPUS_MONTHLY_SUMMARY_OCR_CLEAN, REF, CATEGORIES);
    expect(monthly[0]?.octopusMonthlyKey).toMatch(/^2026-12:/);
    const wallet = parseScreenshotOcrText(WALLET_OCTOPUS_SCREENSHOT_C_OCR, REF, CATEGORIES);
    expect(wallet.every((r) => !r.octopusMonthlyKey)).toBe(true);
    expect(wallet.length).toBeGreaterThan(3);
  });

  it("marks same month+category re-import as duplicate", () => {
    const parsed = parseOctopusMonthlySummaryOcrText(
      OCTOPUS_MONTHLY_SUMMARY_OCR_CLEAN,
      REF,
      CATEGORIES,
    );
    const transport = parsed.find((r) => r.octopusMonthlyKey === "2026-12:交通")!;
    const existing: Transaction[] = [
      {
        id: newId(),
        amount: 1511.7,
        type: "expense",
        categoryId: transport.categoryId!,
        date: transport.date,
        note: transport.note,
        createdAt: REF.toISOString(),
        updatedAt: REF.toISOString(),
      },
    ];
    const marked = markOctopusMonthlySummaryDuplicates(parsed, existing);
    expect(marked.find((r) => r.octopusMonthlyKey === "2026-12:交通")?.isDuplicate).toBe(true);
  });

  it("offers update when same month category total changes", () => {
    const parsed = parseOctopusMonthlySummaryOcrText(
      OCTOPUS_MONTHLY_SUMMARY_OCR_CLEAN,
      REF,
      CATEGORIES,
    );
    const existing: Transaction[] = [
      {
        id: "prior-transport",
        amount: 1400,
        type: "expense",
        categoryId: parsed[0].categoryId!,
        date: parsed[0].date,
        note: octopusMonthlySummaryNote("2026-12", "交通"),
        createdAt: REF.toISOString(),
        updatedAt: REF.toISOString(),
      },
    ];
    const marked = markOctopusMonthlySummaryDuplicates(parsed, existing);
    const row = marked.find((r) => r.octopusMonthlyKey === "2026-12:交通")!;
    expect(row.isDuplicate).toBe(false);
    expect(row.replaceTransactionId).toBe("prior-transport");
    expect(row.parseWarning).toMatch(/更新/);
  });
});