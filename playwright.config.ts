import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./e2e",
    timeout: 30_000,

    use: {
        baseURL: "http://localhost:3000",
        headless: true
    },

    // Start the Next.js dev server for the e2e tests
    webServer: {
        command: "npm run dev -- -p 3000",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,

        // Run the app in "no Redis" mode so these tests stay self-contained
        env: {
            REDIS_URL: ""
        }
    }
});
