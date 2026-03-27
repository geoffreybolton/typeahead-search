import { test, expect } from "@playwright/test";

test("typing shows a suggestion list with results", async ({ page }) => {
    await page.goto("/");

    const input = page.locator("#q");
    await expect(input).toBeVisible();

    await input.fill("a");

    const list = page.locator("#sug-list");
    await expect(list).toBeVisible();

    const items = list.locator("li");
    await expect(items.first()).toBeVisible();

    // Assert a stable property even if ranking changes
    const terms = await items.locator("span").allTextContents();
    expect(terms.length).toBeGreaterThan(0);

    for (const t of terms) {
        expect(t.trim().toLowerCase().startsWith("a")).toBeTruthy();
    }
});

test("clicking a suggestion updates the input and sends /api/observe", async ({ page }) => {
    await page.goto("/");

    const input = page.locator("#q");
    await input.fill("g");

    const list = page.locator("#sug-list");
    await expect(list).toBeVisible();

    const firstItem = list.locator("li").first();
    const firstTerm = await firstItem.locator("span").innerText();

    // Start waiting before the click so the request is not missed
    const observeResponsePromise = page.waitForResponse((resp) => {
        return resp.url().includes("/api/observe") && resp.request().method() === "POST";
    });

    await firstItem.click();

    const observeResp = await observeResponsePromise;
    expect(observeResp.status()).toBe(204);

    await expect(input).toHaveValue(firstTerm);
});

test("clearing the input removes the suggestion list", async ({ page }) => {
    await page.goto("/");

    const input = page.locator("#q");
    await input.fill("a");

    await expect(page.locator("#sug-list")).toBeVisible();

    await input.fill("");

    await expect(page.locator("#sug-list")).toHaveCount(0);
});
