import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
const api = "http://127.0.0.1:5081";
const baseURL = "http://127.0.0.1:5174";
export default defineConfig({
	testDir: "e2e",
	workers: 1,
	use: {
		baseURL,
		timezoneId: "Asia/Tokyo",
		trace: "retain-on-failure",
		launchOptions: { executablePath: process.env.CHROMIUM },
	},
	webServer: [
		{
			command:
				"dotnet run --project ../api --no-launch-profile --no-build -c Release",
			env: {
				ASPNETCORE_URLS: api,
				DatabasePath: join(tmpdir(), randomUUID() + ".db"),
			},
			url: api + "/api/indices",
		},
		{
			command: "npm run dev -- --port 5174",
			env: { API_URL: api },
			url: baseURL,
		},
	],
});
