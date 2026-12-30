import { newId } from "../format";
import { normalizeOcrText } from "./parseWalletOcr";
import { walletDateToIso } from "./parseDates";
import type { Category } from "../../types";
import type { ImportCandidate } from "./types";

/** Stable note prefix — used for same-month category dedup. */
export const OCTOPUS_MONTHLY_NOTE_PREFIX = "八達通月結";

export type OctopusMonthlyCategoryKey = "交通" | "飲食" | "其他" | "購物" | "增值";

const AMOUNT_TAIL = /([\d,]+(?:\.\d+)?)\s*$/;

function classifySummaryLine(collapsed: string): OctopusMonthlyCategoryKey | null {
  if (/全部交易/.test(collapsed)) return null;
  if (/增值/.test(collapsed)) return "增值";
  if (/交通/.test(collapsed)) return "交通";
  if (/吃喝/.test(collapsed)) return "飲食";
  if (/生活/.test(collapsed)) return "其他";
  if (/網上/.test(collapsed) || /網上消費/.test(collapsed)) return "購物";
  // OCR often misreads 網上消費 as 消綱 / 細上消
  if (/消/.test(collapsed) && /綱|費/.test(collapsed) && !/吃喝|生活/.test(collapsed)) {
    return "購物";
  }
  return null;
}

function collapseChinese(line: string): string {
  return line.replace(/\s+/g, "").replace(/／/g, "/");
}

function parseYearMonth(text: string): string | null {
  const m = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
  if (!m) return null;
  return `${m[1]}-${String(Number(m[2])).padStart(2, "0")}`;
}

function parseAsOfDate(text: string, yearMonth: string | null, refDate: Date): Date {
  const asOf = text.match(/資料\s*截至\s*(\d{4}-\d{2}-\d{2})/);
  if (asOf) {
    const [y, mo, d] = asOf[1].split("-").map(Number);
    return new Date(y, mo - 1, d, 12, 0, 0, 0);
  }
  if (yearMonth) {
    const [y, mo] = yearMonth.split("-").map(Number);
    const last = new Date(y, mo, 0, 12, 0, 0, 0);
    return last;
  }
  return new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate(), 12, 0, 0, 0);
}

export function isLikelyOctopusMonthlySummaryOcrText(text: string): boolean {
  const normalized = normalizeOcrText(text);
  const lines = normalized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const collapsedBlob = lines.map((l) => collapseChinese(l)).join("");
  if (
    !/資料截至\d{4}-\d{2}-\d{2}/.test(collapsedBlob) &&
    !/\d{4}年\d{1,2}月/.test(collapsedBlob)
  ) {
    return false;
  }
  if (/HK\$|NT\$|US\$/.test(collapsedBlob)) return false;
  let hits = 0;
  for (const line of lines) {
    const c = collapseChinese(line);
    if (classifySummaryLine(c) && AMOUNT_TAIL.test(c)) hits += 1;
  }
  return hits >= 2;
}

export function octopusMonthlySummaryNote(yearMonth: string, key: OctopusMonthlyCategoryKey): string {
  return `${OCTOPUS_MONTHLY_NOTE_PREFIX}·${yearMonth}·${key}`;
}

export function parseOctopusMonthlySummaryKeyFromNote(note: string): string | null {
  const m = note.match(/八達通月結·(\d{4}-\d{2})·(交通|飲食|其他|購物|增值)/);
  if (!m) return null;
  return `${m[1]}:${m[2]}`;
}

export function resolveOctopusMonthlyCategoryId(
  key: OctopusMonthlyCategoryKey,
  categories: Category[],
): string | null {
  if (key === "增值") return null;
  let name = key;
  if (key === "購物" && !categories.some((c) => c.name === "購物" && c.type === "expense")) {
    name = "其他";
  }
  return categories.find((c) => c.name === name && c.type === "expense")?.id ?? null;
}

export function parseOctopusMonthlySummaryOcrText(
  text: string,
  refDate = new Date(),
  categories: Category[] = [],
): ImportCandidate[] {
  const normalized = normalizeOcrText(text);
  const lines = normalized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const collapsedBlob = lines.map((l) => collapseChinese(l)).join("");
  const yearMonth = parseYearMonth(collapsedBlob);
  const summaryDate = parseAsOfDate(collapsedBlob, yearMonth, refDate);
  const dateIso = walletDateToIso(summaryDate);

  const candidates: ImportCandidate[] = [];

  for (const line of lines) {
    const collapsed = collapseChinese(line);
    if (/全部交易/.test(collapsed)) continue;

    const amountMatch = collapsed.match(AMOUNT_TAIL);
    if (!amountMatch) continue;

    const amount = Number(amountMatch[1].replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount < 0) continue;

    const categoryKey = classifySummaryLine(collapsed);
    if (!categoryKey) continue;

    if (categoryKey === "購物" && amount === 0) continue;

    const ym = yearMonth ?? `${summaryDate.getFullYear()}-${String(summaryDate.getMonth() + 1).padStart(2, "0")}`;
    const monthlyKey = `${ym}:${categoryKey}`;
    const note = octopusMonthlySummaryNote(ym, categoryKey);

    if (categoryKey === "增值") {
      candidates.push({
        id: newId(),
        merchant: "增值（八達通儲值，非支出）",
        amount,
        currency: "HKD",
        type: "income",
        date: dateIso,
        note,
        categoryId: null,
        selected: false,
        isDuplicate: false,
        parseWarning: "八達通增值／儲值，預設不記帳",
        octopusMonthlyKey: monthlyKey,
      });
      continue;
    }

    const categoryId = resolveOctopusMonthlyCategoryId(categoryKey, categories);
    candidates.push({
      id: newId(),
      merchant: `八達通月結·${categoryKey}`,
      amount,
      currency: "HKD",
      type: "expense",
      date: dateIso,
      note,
      categoryId,
      selected: true,
      isDuplicate: false,
      octopusMonthlyKey: monthlyKey,
    });
  }

  return candidates;
}

/** Real OCR from Octopus app monthly category summary (chi_tra+eng), Dec 2026. */
export const OCTOPUS_MONTHLY_SUMMARY_OCR = `
< Tooatiney
No"
< 2026 年 12 月
資料 截至 2026-12-29
三 全 部 交易
十 "增值 2566.1
© 交通 1511.7
0 吃 喝 792.0
O 生 活 / 其 他 186.0
把 》 細 上 消 綱 0.0
`.trim();

/** Cleaner fixture when OCR spacing is ideal. */
export const OCTOPUS_MONTHLY_SUMMARY_OCR_CLEAN = `
Octopus 3
193020928(4)
2026 年 12 月
資料截至 2026-12-29
全部交易
增值 2566.1
交通 1511.7
吃喝 792.0
生活/其他 186.0
網上消費 0.0
`.trim();