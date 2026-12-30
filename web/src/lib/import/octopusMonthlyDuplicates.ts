import type { Transaction } from "../../types";
import type { ImportCandidate } from "./types";
import {
  OCTOPUS_MONTHLY_NOTE_PREFIX,
  parseOctopusMonthlySummaryKeyFromNote,
} from "./parseOctopusMonthlySummaryOcr";
import { amountsMatchImport } from "./duplicates";

export function markOctopusMonthlySummaryDuplicates(
  candidates: ImportCandidate[],
  existing: Transaction[],
): ImportCandidate[] {
  const summaryTxByKey = new Map<string, Transaction>();
  for (const t of existing) {
    const key = parseOctopusMonthlySummaryKeyFromNote(t.note);
    if (key) summaryTxByKey.set(key, t);
  }

  return candidates.map((c) => {
    if (!c.octopusMonthlyKey) return c;
    const prior = summaryTxByKey.get(c.octopusMonthlyKey);
    if (!prior) return c;

    const sameAmount = amountsMatchImport(c.amount, prior.amount);
    if (sameAmount) {
      return {
        ...c,
        isDuplicate: true,
        duplicateSource: "ledger",
        selected: false,
        parseWarning: "同月同類別摘要已記錄",
      };
    }

    return {
      ...c,
      replaceTransactionId: prior.id,
      parseWarning: "同月摘要金額已變更；加入時會更新原有列",
    };
  });
}

const INDIVIDUAL_OCTOPUS =
  /八達通|Octopus|OCTOPUS|鐵路|車資|巴士\s|B新界|B鐵路|^B\s|乘車|港鐵|MTR/i;

export function octopusMonthlyDoubleCountWarning(
  yearMonth: string | null,
  transactions: Transaction[],
): string | null {
  if (!yearMonth) return null;
  const [y, m] = yearMonth.split("-").map(Number);
  const inMonth = transactions.filter((t) => {
    const d = new Date(t.date);
    if (d.getFullYear() !== y || d.getMonth() + 1 !== m) return false;
    if (t.note.startsWith(OCTOPUS_MONTHLY_NOTE_PREFIX)) return false;
    return INDIVIDUAL_OCTOPUS.test(t.note);
  });
  if (inMonth.length === 0) return null;
  return `此月份已有 ${inMonth.length} 筆八達通／交通相關單筆交易。再匯入月結分類總額可能重複計算支出，請確認後再加入。`;
}

export function yearMonthFromOctopusSummaryCandidates(
  candidates: ImportCandidate[],
): string | null {
  const key = candidates.find((c) => c.octopusMonthlyKey)?.octopusMonthlyKey;
  if (!key) return null;
  return key.split(":")[0] ?? null;
}