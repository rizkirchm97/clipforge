/// <reference types="@wdio/globals/types" />
import { browser, $, expect } from '@wdio/globals';
import { describe, it } from 'mocha';

const heading = () => $('h1');

describe('ClipForge (real app)', () => {
	it('opens on the login route of the bundled frontend', async () => {
		await expect(heading()).toBeDisplayed();
		// Windows serves the bundle from http://tauri.localhost, Linux from tauri://localhost.
		expect(await browser.getUrl()).toMatch(
			/^(http:\/\/tauri\.localhost|tauri:\/\/localhost)\/login$/
		);
	});

	it('blocks connections that the CSP does not allow', async () => {
		const result = await browser.execute(
			() =>
				new Promise<string>((done) => {
					let violated = '';
					document.addEventListener('securitypolicyviolation', (e) => {
						violated = e.violatedDirective;
					});
					fetch('http://127.0.0.1:5999/csp-probe')
						.then(() => done('allowed'))
						.catch(() => setTimeout(() => done(violated || 'failed without CSP'), 100));
				})
		);
		expect(result).toBe('connect-src');
	});

	it('maximizes and restores from the title bar buttons (Windows)', async function () {
		if (process.platform !== 'win32') this.skip();
		await $('button[aria-label="Maximize"]').click();
		await expect($('button[aria-label="Restore"]')).toBeDisplayed();
		await $('button[aria-label="Restore"]').click();
		await expect($('button[aria-label="Maximize"]')).toBeDisplayed();
		await expect($('button[aria-label="Minimize"]')).toBeDisplayed();
		await expect($('button[aria-label="Close"]')).toBeDisplayed();
	});

	it('keeps the chosen language after a restart', async () => {
		await $('select').selectByAttribute('value', 'id');
		await expect(heading()).toHaveText('Masuk');
		await browser.reloadSession();
		await expect(heading()).toHaveText('Masuk');
	});
});
