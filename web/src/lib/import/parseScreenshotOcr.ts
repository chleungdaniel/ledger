import { isLikelyPayMeOcrText, parsePayMeOcrText } from "./parsePayMeOcr";
import {
  isLikelyOctopusMonthlySummaryOcrText,
  parseOctopusMonthlySummaryOcrText,
} from "./parseOctopusMonthlySummaryOcr";
import { parseWalletOcrText } from "./parseWalletOcr";
import type { Category } from "../../types";
import type { ImportCandidate } from "./types";

export function parseScreenshotOcrText(
  text: string,
  refDate = new Date(),
  categories: Category[] = [],
): ImportCandidate[] {
  if (isLikelyPayMeOcrText(text)) {
    return parsePayMeOcrText(text, refDate);
  }
  if (isLikelyOctopusMonthlySummaryOcrText(text)) {
    return parseOctopusMonthlySummaryOcrText(text, refDate, categories);
  }
  return parseWalletOcrText(text, refDate);
}
