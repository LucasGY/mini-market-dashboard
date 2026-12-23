import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
	await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
});

test("AC01 AC02 AC03 AC04 AC06 AC10 AC12 first visit, keyboard, reload and lost response", async ({
	page,
	request,
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	const read = async () => (await request.get("/api/indices")).json();
	await page.goto("/");
	await expect(page.getByText("+2.00%")).toBeVisible();
	await expect(page.getByText("-1.50%")).toBeVisible();
	const cards = page.locator("article");
	const checkWidth = async () =>
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		).toBe(true);
	await checkWidth();
	expect((await cards.first().boundingBox())?.y).toEqual(
		(await cards.last().boundingBox())?.y,
	);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: "test-results/light.png" });
	await page.getByLabel("Dark theme").click();
	await page.screenshot({ path: "test-results/dark.png" });
	await page.getByLabel("Light theme").click();
	await page.setViewportSize({ width: 375, height: 812 });
	await checkWidth();
	expect((await cards.last().boundingBox())?.y).toBeGreaterThan(400);
	await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
	const before = await read();
	expect(before.revision).toBe(1);
	const refresh = page.getByRole("button", { name: "Refresh", exact: true });
	await page.keyboard.press("Tab");
	await page.keyboard.press("Tab");
	await expect(refresh).toBeFocused();
	await expect(refresh).toHaveCSS("outline-style", "solid");
	let calls = 0;
	await page.route("**/refresh", async (route) => {
		calls++;
		await new Promise((r) => setTimeout(r, 300));
		await route.continue();
	});
	await page.keyboard.press("Enter");
	await expect(page.getByText("Refreshing…")).toBeDisabled();
	await page.keyboard.press("Enter");
	await expect(refresh).toBeEnabled();
	expect(calls).toBe(1);
	const saved = await read();
	expect(saved.revision).toBe(2);
	await page.reload();
	await expect(refresh).toBeEnabled();
	expect(await read()).toEqual(saved);
	const content = await cards.allTextContents();
	await page.route("**/refresh", async (route) => {
		await route.fetch();
		await route.abort();
	});
	await refresh.click();
	await expect(page.getByText(/Refresh failed/)).toBeVisible();
	expect(await cards.allTextContents()).toEqual(content);
	await page.reload();
	await expect(refresh).toBeEnabled();
	expect((await read()).revision).toBe(3);
});

test("AC09 AC11 AC12 AC13 keyboard retry and ET in Tokyo", async ({ page }) => {
	let attempts = 0;
	await page.route("**/indices", async (route) => {
		attempts++;
		if (attempts === 1) return route.fulfill({ status: 503 });
		const result = {
			revision: 1,
			generatedAtUtc: "",
			indices: [
				{ symbol: "SPX", name: "S&P 500", level: 6120, dailyChangePercent: 2 },
				{
					symbol: "NDX",
					name: "Nasdaq-100",
					level: 19700,
					dailyChangePercent: -1.5,
				},
			],
		};
		result.generatedAtUtc =
			attempts === 2 ? "2026-06-21T19:30:00Z" : "2026-12-21T20:30:00Z";
		await route.fulfill({ json: result });
	});
	await page.goto("/");
	const retry = page.getByRole("button", { name: "Retry" });
	await expect(retry).toBeVisible();
	for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
	await expect(retry).toBeFocused();
	await expect(retry).toHaveCSS("outline-style", "solid");
	await page.keyboard.press("Enter");
	await expect(page.getByText("21 Jun 2026, 15:30:00 ET")).toHaveCount(2);
	await page.reload();
	await expect(page.getByText("21 Dec 2026, 15:30:00 ET")).toHaveCount(2);
});

test("AC14 AC15 late revision cannot replace newer cards", async ({ page }) => {
	const snapshot = {
		revision: 5,
		generatedAtUtc: "2026-12-21T20:30:00Z",
		indices: [
			{ symbol: "SPX", name: "S&P 500", level: 6120, dailyChangePercent: 2 },
			{
				symbol: "NDX",
				name: "Nasdaq-100",
				level: 19700,
				dailyChangePercent: -1.5,
			},
		],
	};
	await page.route("**/indices", (route) => route.fulfill({ json: snapshot }));
	await page.route("**/refresh", (route) =>
		route.fulfill({
			json: {
				...snapshot,
				revision: 4,
				generatedAtUtc: "2026-12-21T20:29:00Z",
			},
		}),
	);
	await page.goto("/");
	await page.getByText("Refresh", { exact: true }).click();
	await expect(page.getByText(/Refresh failed/)).toBeVisible();
	await expect(page.getByText("21 Dec 2026, 15:30:00 ET")).toHaveCount(2);
});
