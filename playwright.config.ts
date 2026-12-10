import { defineConfig, devices } from '@playwright/test';

// Frontend only, in Chromium, with the Tauri backend mocked (tests/ui/mock-ipc.ts).
// The real WebView2/WebKitGTK app is covered by the E2E suite (tests/e2e).
export default defineConfig({
	testDir: 'tests/ui',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: 'http://localhost:4173',
		locale: 'en-US',
		viewport: { width: 1280, height: 720 },
		trace: 'retain-on-failure'
	},
	expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } }
		}
	],
	webServer: {
		command:
			'bun build tests/ui/mock-ipc.ts --outfile tests/ui/.generated/mock-ipc.js --format iife --target browser && bun run build && bunx vite preview --port 4173 --strictPort',
		url: 'http://localhost:4173',
		reuseExistingServer: !process.env.CI,
		timeout: 180_000
	}
});
