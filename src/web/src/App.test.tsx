// @vitest-environment jsdom
import { afterEach, test, expect, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import App from "./App";
const saved = {
	revision: 2,
	generatedAtUtc: "2026-12-21T20:30:00Z",
	indices: [
		{ name: "S&P 500", symbol: "SPX", level: 6120, dailyChangePercent: 2 },
		{
			name: "Nasdaq-100",
			symbol: "NDX",
			level: 19700,
			dailyChangePercent: -1.5,
		},
	],
};
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

test("AC01 AC03 AC04 loading, empty, initialize", async () => {
	const respond = Promise.withResolvers<Response>();
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(new Response(null, { status: 204 }))
		.mockReturnValueOnce(respond.promise);
	vi.stubGlobal("fetch", fetch);
	render(<App />);
	screen.getByText("Loading…");
	await screen.findByText(/No saved data/);
	expect(fetch.mock.calls[1][0]).toBe("/api/snapshot/initialize");
	respond.resolve(Response.json(saved));
	await screen.findByText("6,120.00");
	expect(screen.getByText("+2.00%").closest("article")?.className).toBe("gain");
	expect(screen.getByText("-1.50%").closest("article")?.className).toBe("loss");
});

test("AC05 AC09 AC13 failed read never initializes, retry renders neutral", async () => {
	const fetch = vi
		.fn()
		.mockRejectedValueOnce(Error())
		.mockResolvedValueOnce(
			Response.json({
				...saved,
				indices: [
					{ ...saved.indices[0], level: 5999.99, dailyChangePercent: 0 },
					saved.indices[1],
				],
			}),
		);
	vi.stubGlobal("fetch", fetch);
	render(<App />);
	fireEvent.click(await screen.findByText("Retry"));
	expect((await screen.findByText("0.00%")).closest("article")?.className).toBe(
		"flat",
	);
	expect(fetch.mock.calls.map((args) => args[0])).toEqual([
		"/api/indices",
		"/api/indices",
	]);
});

test.each([
	{ revision: 1 },
	{ generatedAtUtc: undefined },
	{ generatedAtUtc: "2026-02-31T12:00:00Z" },
	{ indices: [saved.indices[0]] },
])("AC06 AC14 AC15 reject stale or malformed %j then recover", async (bad) => {
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(Response.json(saved))
		.mockResolvedValueOnce(Response.json({ ...saved, revision: 3, ...bad }))
		.mockResolvedValueOnce(
			Response.json({
				...saved,
				revision: 4,
				generatedAtUtc: "2026-12-21T20:31:00Z",
			}),
		);
	vi.stubGlobal("fetch", fetch);
	render(<App />);
	const button = await screen.findByText("Refresh");
	fireEvent.click(button);
	fireEvent.click(button);
	await screen.findByText(/Refresh failed/);
	expect(fetch).toHaveBeenCalledTimes(2);
	expect(screen.getAllByText("21 Dec 2026, 15:30:00 ET")).toHaveLength(2);
	fireEvent.click(button);
	await screen.findAllByText("21 Dec 2026, 15:31:00 ET");
	expect(screen.queryByText(/Refresh failed/)).toBeNull();
});
