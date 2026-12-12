import { describe, expect, it } from "vitest";
import {
  decodeParamValue,
  isBareCurrencyOnlyText,
  normalizeShortcutFields,
  parseFieldsFromNotificationText,
  parseShortcutAmount,
} from "./parseShortcutAmount";
import { parseDeepLink } from "./deeplink";

describe("parseShortcutAmount", () => {
  it("parses HK$ and currency variants", () => {
    expect(parseShortcutAmount("HK$7.90").amount).toBe(7.9);
    expect(parseShortcutAmount("$7.90").amount).toBe(7.9);
    expect(parseShortcutAmount("7.90 HKD").amount).toBe(7.9);
    expect(parseShortcutAmount("HKD 7.90").amount).toBe(7.9);
    expect(parseShortcutAmount("港幣 7.90").amount).toBe(7.9);
  });

  it("handles spaces and full-width digits", () => {
    expect(parseShortcutAmount("HK$\u00a07.90").amount).toBe(7.9);
    expect(parseShortcutAmount("７．９０").amount).toBe(7.9);
  });

  it("handles comma decimal and thousands", () => {
    expect(parseShortcutAmount("7,90").amount).toBe(7.9);
    expect(parseShortcutAmount("1,234.56").amount).toBe(1234.56);
  });

  it("uses absolute value and flags income hints", () => {
    expect(parseShortcutAmount("-7.90").amount).toBe(7.9);
    expect(parseShortcutAmount("-7.90").suggestIncome).toBe(true);
    expect(parseShortcutAmount("+7.90").amount).toBe(7.9);
    expect(parseShortcutAmount("退款 HK$12").suggestIncome).toBe(true);
  });

  it("strips newlines", () => {
    expect(parseShortcutAmount("HK$7.90\n").amount).toBe(7.9);
  });

  it("parses zh-Hant-HK currency formatting", () => {
    const formatted = new Intl.NumberFormat("zh-Hant-HK", {
      style: "currency",
      currency: "HKD",
    }).format(7.9);
    expect(parseShortcutAmount(formatted).amount).toBe(7.9);
  });

  it("decodes double-encoded values", () => {
    const once = encodeURIComponent("HK$7.90");
    const twice = encodeURIComponent(once);
    expect(parseShortcutAmount(twice).amount).toBe(7.9);
    expect(decodeParamValue(twice)).toBe("HK$7.90");
  });
});

describe("parseDeepLink", () => {
  it("parses shortcut-style query params", () => {
    const p = parseDeepLink(
      "?add=1&amount=HK%24261.80&merchant=Five%20Guys&type=expense",
    );
    expect(p?.amount).toBe(261.8);
    expect(p?.merchant).toBe("Five Guys");
    expect(p?.type).toBe("expense");
  });

  it("reads amount aliases; auto=1 alone does not silent-save", () => {
    const p = parseDeepLink("?add=1&amount=12.5&merchant=Uber&auto=1");
    expect(p?.silentAutoSave).toBe(false);
    const p2 = parseDeepLink("?add=1&a=9.5&m=Test");
    expect(p2?.amount).toBe(9.5);
    expect(p2?.merchant).toBe("Test");
  });

  it("silent save only with confirm=0", () => {
    const p = parseDeepLink(
      "?add=1&amount=3&merchant=Test&type=expense&auto=1&confirm=0",
    );
    expect(p?.silentAutoSave).toBe(true);
  });

  it("flags missing amount after normalization", () => {
    const p = parseDeepLink("?add=1&merchant=Octopus&auto=1");
    expect(p?.amount).toBeNull();
    expect(p?.amountMissing).toBe(true);
    expect(p?.merchant).toBe("Octopus");
  });

  it("parses Octopus combined merchant string", () => {
    const p = parseDeepLink(
      "?add=1&merchant=%E9%90%B5%E8%B7%AF%EF%BC%9AHK%247.90&type=expense",
    );
    expect(p?.amount).toBe(7.9);
    expect(p?.merchant).toBe("鐵路");
  });

  it("parses combined string in amount param", () => {
    const p = parseDeepLink(
      "?add=1&amount=%E9%90%B5%E8%B7%AF%EF%BC%9AHK%247.90&type=expense",
    );
    expect(p?.amount).toBe(7.9);
    expect(p?.merchant).toBe("鐵路");
  });

  it("parses notification text param when amount/merchant empty", () => {
    const p = parseDeepLink(
      "?add=1&amount=&merchant=&text=%E9%90%B5%E8%B7%AF%EF%BC%9AHK%247.90&type=expense",
    );
    expect(p?.amount).toBe(7.9);
    expect(p?.merchant).toBe("鐵路");
    expect(p?.amountMissing).toBe(false);
  });

  it("opens add flow with only text param", () => {
    const p = parseDeepLink(
      "?add=1&text=HK%2412.50%20at%20Starbucks&type=expense",
    );
    expect(p?.amount).toBe(12.5);
    expect(p?.merchant).toBe("Starbucks");
  });

  it("accepts body and raw aliases", () => {
    expect(parseDeepLink("?add=1&body=HK%241.00%20at%20Test")?.amount).toBe(1);
    expect(parseDeepLink("?add=1&raw=HK%242.00%20at%20Raw")?.amount).toBe(2);
  });
});

describe("normalizeShortcutFields", () => {
  it("splits colon-separated Octopus text", () => {
    const n = normalizeShortcutFields(null, "鐵路：HK$7.90");
    expect(n.amount).toBe(7.9);
    expect(n.merchant).toBe("鐵路");
  });

  it("prefers structured fields and fills gaps from notification text", () => {
    const n = normalizeShortcutFields("5", "", "鐵路：HK$7.90");
    expect(n.amount).toBe(5);
    expect(n.merchant).toBe("鐵路");
  });

  it("parses notification-only text param", () => {
    const n = normalizeShortcutFields(null, null, "鐵路：HK$7.90");
    expect(n.amount).toBe(7.9);
    expect(n.merchant).toBe("鐵路");
  });
});

describe("parseFieldsFromNotificationText", () => {
  it("parses English at-merchant lines", () => {
    const n = parseFieldsFromNotificationText("HK$12.50 at Starbucks");
    expect(n.amount).toBe(12.5);
    expect(n.merchant).toBe("Starbucks");
  });

  it("parses PayMe-style merchant dash amount", () => {
    const n = parseFieldsFromNotificationText("7-Eleven - 28.00");
    expect(n.amount).toBe(28);
    expect(n.merchant).toBe("7-Eleven");
  });

  it("picks the best line from multi-line bodies", () => {
    const n = parseFieldsFromNotificationText("八達通\n鐵路：HK$7.90");
    expect(n.amount).toBe(7.9);
    expect(n.merchant).toBe("鐵路");
  });

  it("parses screenshot-style Citi Octopus 儲值 notification (title + 儲值 + balance)", () => {
    const n = parseFieldsFromNotificationText(
      "Citi 八達通卡\n儲值：+HK$400.00\n你的新餘額為 HK$664.20",
    );
    expect(n.amount).toBe(400);
    expect(n.merchant).toBe("Citi 八達通卡 · 儲值");
    expect(n.suggestIncome).toBe(true);
  });

  it("prefers 儲值 when balance line appears first", () => {
    const n = parseFieldsFromNotificationText(
      "你的新餘額為 HK$664.20\n儲值：+HK$400.00",
    );
    expect(n.amount).toBe(400);
    expect(n.merchant).toBe("儲值");
    expect(n.suggestIncome).toBe(true);
  });

  it("still supports 增值 wording", () => {
    const n = parseFieldsFromNotificationText("增值：+HK$400.00\n你的新餘額為 HK$664.20");
    expect(n.amount).toBe(400);
    expect(n.merchant).toBe("增值");
  });

  it("does not treat balance-only body as a spend amount", () => {
    const n = parseFieldsFromNotificationText("你的新餘額為 HK$664.20");
    expect(n.amount).toBeNull();
    expect(n.merchant).toBe("");
  });

  it("detects bare currency-only notification text", () => {
    expect(isBareCurrencyOnlyText("HK$664.20")).toBe(true);
    expect(isBareCurrencyOnlyText("HK$664.2")).toBe(true);
    expect(isBareCurrencyOnlyText("儲值：+HK$400.00")).toBe(false);
    expect(isBareCurrencyOnlyText("HK$12.50 at Starbucks")).toBe(false);
  });
});

describe("normalizeShortcutFields — Citi Octopus top-up", () => {
  it("overrides balance-only amount param when notification has top-up line", () => {
    const body = "儲值：+HK$400.00\n你的新餘額為 HK$664.20";
    const n = normalizeShortcutFields("HK$664.20", "", body);
    expect(n.amount).toBe(400);
    expect(n.merchant).toBe("儲值");
    expect(n.suggestIncome).toBe(true);
  });

  it("ignores bare currency text even when amount param matches", () => {
    const n = normalizeShortcutFields("HK$664.20", "", "HK$664.20");
    expect(n.amount).toBeNull();
    expect(n.merchant).toBe("");
  });

  it("keeps explicit structured amount when notification is unrelated", () => {
    const n = normalizeShortcutFields("5", "", "鐵路：HK$7.90");
    expect(n.amount).toBe(5);
    expect(n.merchant).toBe("鐵路");
  });
});

describe("parseDeepLink — Citi Octopus top-up", () => {
  it("parses screenshot wording in text param as income", () => {
    const raw = "Citi 八達通卡\n儲值：+HK$400.00\n你的新餘額為 HK$664.20";
    const text = encodeURIComponent(raw);
    const p = parseDeepLink(`?add=1&text=${text}&type=expense`);
    expect(p?.amount).toBe(400);
    expect(p?.merchant).toBe("Citi 八達通卡 · 儲值");
    expect(p?.type).toBe("income");
    expect(p?.amountMissing).toBe(false);
  });

  it("flags missing amount for balance-only notification body", () => {
    const text = encodeURIComponent("你的新餘額為 HK$664.20");
    const p = parseDeepLink(`?add=1&text=${text}&type=expense`);
    expect(p?.amount).toBeNull();
    expect(p?.amountMissing).toBe(true);
  });

  it("flags missing amount for bare HK$664.2 payload (matches user screenshot)", () => {
    const text = encodeURIComponent("HK$664.20");
    const p = parseDeepLink(`?add=1&text=${text}&type=expense`);
    expect(p?.amount).toBeNull();
    expect(p?.amountMissing).toBe(true);
    expect(p?.merchant).toBe("");
  });

  it("still allows structured amount without text (Transaction automation)", () => {
    const p = parseDeepLink("?add=1&amount=3&type=expense&merchant=Test");
    expect(p?.amount).toBe(3);
    expect(p?.amountMissing).toBe(false);
  });
});

describe("parseDeepLink income", () => {
  it("infers income from negative amount", () => {
    const p = parseDeepLink("?add=1&amount=-50&merchant=Refund&type=expense");
    expect(p?.type).toBe("income");
    expect(p?.amount).toBe(50);
  });
});
