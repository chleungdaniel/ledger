import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import { openQuickAdd } from "./helpers";

const artifactsDir = process.env.ARTIFACTS_DIR ?? "/opt/cursor/artifacts/screenshots";

async function box(locator: Locator) {
  const value = await locator.boundingBox();
  expect(value, await locator.evaluate((el) => el.className)).toBeTruthy();
  return value!;
}

function sideBySide(left: { x: number; y: number; width: number }, right: { x: number; y: number }) {
  expect(left.x + left.width).toBeLessThanOrEqual(right.x + 2);
  expect(Math.abs(left.y - right.y)).toBeLessThan(24);
}

function stacked(top: { x: number; y: number; height: number }, bottom: { x: number; y: number }) {
  expect(top.y + top.height).toBeLessThanOrEqual(bottom.y + 8);
  expect(Math.abs(top.x - bottom.x)).toBeLessThan(24);
}

async function seedExpense(page: Page) {
  await page.goto("./");
  await openQuickAdd(page, "expense");
  await page.getByTestId("tx-amount").fill("42");
  await page.getByTestId("tx-cat-飲食").click();
  await page.getByTestId("tx-save").click();
  await expect(page.getByTestId("home-page")).toBeVisible();
  await expect(page.getByTestId("home-day-group")).toBeVisible();
}

test("iPhone Duo cover stays one column and the open screen uses two", async ({ page }) => {
  await page.setViewportSize({ width: 382, height: 600 });
  await seedExpense(page);

  const homeChart = page.getByTestId("home-duo").locator(".duo-split__chart");
  const homeList = page.getByTestId("home-duo").locator(".duo-split__list");

  stacked(await box(homeChart), await box(homeList));
  await page.screenshot({
    path: path.join(artifactsDir, "duo-home-cover-382.png"),
    fullPage: false,
  });

  await page.setViewportSize({ width: 385, height: 600 });
  stacked(await box(homeChart), await box(homeList));

  await page.setViewportSize({ width: 594, height: 406 });
  stacked(await box(homeChart), await box(homeList));

  await page.setViewportSize({ width: 669, height: 880 });
  sideBySide(await box(homeChart), await box(homeList));
  await page.screenshot({
    path: path.join(artifactsDir, "duo-home-open-669.png"),
    fullPage: false,
  });

  await page.getByTestId("tab-reports").click();
  await expect(page.getByTestId("reports-duo")).toBeVisible();
  const reportChart = page.getByTestId("reports-duo").locator(".duo-split__chart");
  const reportList = page.getByTestId("reports-duo").locator(".duo-split__list");
  sideBySide(await box(reportChart), await box(reportList));
  await reportList.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(artifactsDir, "duo-reports-open-669.png"),
    fullPage: false,
  });

  await page.setViewportSize({ width: 382, height: 600 });
  stacked(await box(reportChart), await box(reportList));
  await page.screenshot({
    path: path.join(artifactsDir, "duo-reports-cover-382.png"),
    fullPage: false,
  });

  await page.setViewportSize({ width: 385, height: 600 });
  stacked(await box(reportChart), await box(reportList));

  await page.setViewportSize({ width: 669, height: 880 });
  await page.getByTestId("tab-home").click();
  await page.getByTestId("home-fab").click();
  const addSheet = page.locator(".hk-fab-sheet__panel");
  const expense = page.getByTestId("quick-expense");
  const income = page.getByTestId("quick-income");
  expect((await box(addSheet)).width).toBeLessThanOrEqual(480);
  stacked(await box(expense), await box(income));
  await expense.click();
  const form = page.getByTestId("tx-form-sheet");
  await expect(form).toBeVisible();
  expect((await box(form.locator(".sheet-panel"))).width).toBeLessThanOrEqual(480);
  const formAmount = form.getByTestId("tx-amount");
  const formCategory = form.getByTestId("tx-cat-飲食");
  const formAmountBox = await box(formAmount);
  const formCategoryBox = await box(formCategory);
  expect(formAmountBox.y + formAmountBox.height).toBeLessThanOrEqual(formCategoryBox.y + 8);
  await page.screenshot({
    path: path.join(artifactsDir, "duo-add-sheet-669.png"),
    fullPage: false,
  });
  await form.getByRole("button", { name: "取消" }).click();

  await page.getByTestId("home-menu-btn").click();
  await page.getByTestId("quick-import").click();
  const importPage = page.getByTestId("import-page");
  await expect(importPage).toBeVisible();
  expect((await box(importPage)).width).toBeLessThanOrEqual(480);
  await page.screenshot({
    path: path.join(artifactsDir, "duo-import-669.png"),
    fullPage: false,
  });

  await page.setViewportSize({ width: 669, height: 880 });
  await page.goto("./?add=1&text=" + encodeURIComponent("鐵路：HK$7.90") + "&type=expense");
  const inbox = page.getByTestId("imports-inbox-page");
  await expect(inbox).toBeVisible();
  expect((await box(inbox)).width).toBeLessThanOrEqual(480);
  const amount = page.getByTestId("tx-amount");
  const save = page.getByTestId("deeplink-confirm-save");
  const amountBox = await box(amount);
  const saveBox = await box(save);
  expect(amountBox.y + amountBox.height).toBeLessThanOrEqual(saveBox.y + 8);
  await page.screenshot({
    path: path.join(artifactsDir, "duo-deeplink-669.png"),
    fullPage: false,
  });
});
