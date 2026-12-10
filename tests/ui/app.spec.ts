import { expect, test, type Page } from '@playwright/test';
import { LOG_DIR } from './fixtures';
import type { Call, Scenario } from './mock-ipc';

async function open(page: Page, scenario: Scenario = {}) {
	await page.addInitScript((s) => (window.__CF_SCENARIO__ = s), scenario);
	await page.addInitScript({ path: 'tests/ui/.generated/mock-ipc.js' });
	await page.goto('/');
}

const calls = (page: Page, cmd: string) =>
	page.evaluate((c) => window.__CF_CALLS__.filter((x: Call) => x.cmd === c), cmd);

test.describe('first run', () => {
	test('routes to login in the OS language and saves it', async ({ page }) => {
		await open(page);

		await expect(page).toHaveURL(/\/login$/);
		await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		expect(await calls(page, 'set_locale')).toEqual([
			{ cmd: 'set_locale', payload: { locale: 'en' } }
		]);
	});

	test.describe('on an Indonesian OS', () => {
		test.use({ locale: 'id-ID' });

		test('uses Indonesian', async ({ page }) => {
			await open(page);

			await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible();
			await expect(page.locator('html')).toHaveAttribute('lang', 'id');
		});
	});
});

test('a saved locale wins over the OS language and is not re-saved', async ({ page }) => {
	await open(page, { locale: 'id' });

	await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible();
	expect(await calls(page, 'set_locale')).toEqual([]);
});

test('switching language saves it and re-renders every text', async ({ page }) => {
	await open(page, { locale: 'en' });
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

	await page.getByLabel('Language').selectOption('id');

	await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Tutup' })).toBeVisible();
	expect(await calls(page, 'set_locale')).toContainEqual({
		cmd: 'set_locale',
		payload: { locale: 'id' }
	});
});

test('a failed startup shows the error screen instead of the app', async ({ page }) => {
	await open(page, { bootstrapError: { code: 'db', message: 'database error: disk I/O error' } });

	const alert = page.getByRole('alert');
	await expect(alert.getByRole('heading', { name: 'ClipForge failed to start' })).toBeVisible();
	await expect(alert).toContainText('The local database cannot be accessed.');
	await expect(alert).toContainText('Error code: db');
	await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
});

test('the startup failure screen shows and opens the log folder', async ({ page }) => {
	await open(page, { bootstrapError: { code: 'db', message: 'database error: disk I/O error' } });

	const alert = page.getByRole('alert');
	await expect(alert).toContainText('Logs are saved in:');
	await expect(alert).toContainText(LOG_DIR);
	await alert.getByRole('button', { name: 'Open log folder' }).click();

	await expect
		.poll(() => calls(page, 'plugin:opener|open_path'))
		.toEqual([{ cmd: 'plugin:opener|open_path', payload: { path: LOG_DIR } }]);
});

test('design tokens and self-hosted fonts are applied', async ({ page }) => {
	await open(page);
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

	const style = await page.evaluate(async () => {
		await document.fonts.ready;
		const html = getComputedStyle(document.documentElement);
		return {
			background: html.backgroundColor,
			color: html.color,
			// load() resolves to the matching self-hosted faces (none if @font-face is missing)
			sansLoaded: (await document.fonts.load('13px "Plus Jakarta Sans Variable"')).length > 0,
			monoLoaded: (await document.fonts.load('12px "JetBrains Mono Variable"')).length > 0
		};
	});
	expect(style).toEqual({
		background: 'rgb(9, 9, 11)',
		color: 'rgb(250, 250, 250)',
		sansLoaded: true,
		monoLoaded: true
	});
});

test.describe('screenshots', () => {
	test('login placeholder', async ({ page }) => {
		await open(page, { locale: 'en' });
		await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
		await expect(page).toHaveScreenshot('login.png');
	});

	test('startup failure', async ({ page }) => {
		await open(page, { bootstrapError: { code: 'db', message: 'database error: disk I/O error' } });
		await expect(page.getByRole('alert')).toBeVisible();
		await expect(page).toHaveScreenshot('startup-failure.png');
	});

	test('title bar with close hover', async ({ page }) => {
		await open(page, { locale: 'en' });
		await page.getByRole('button', { name: 'Close' }).hover();
		await expect(page.locator('header')).toHaveScreenshot('titlebar-close-hover.png');
	});
});
