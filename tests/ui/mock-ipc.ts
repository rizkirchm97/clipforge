// Bundled to an IIFE and injected before the app boots: stands in for the Rust backend.
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { LOG_DIR } from './fixtures';

export type Scenario = {
	/** Saved locale returned by app_bootstrap (null = first run). */
	locale?: string | null;
	/** When set, app_bootstrap rejects with this AppError. */
	bootstrapError?: { code: string; message: string };
};
export type Call = { cmd: string; payload: unknown };

declare global {
	interface Window {
		__CF_SCENARIO__?: Scenario;
		__CF_CALLS__: Call[];
	}
}

// sessionStorage survives the document reload that a language change triggers.
const KEY = 'cf-mock';
const scenario = window.__CF_SCENARIO__ ?? {};
const stored = sessionStorage.getItem(KEY);
const state: { locale: string | null; calls: Call[] } = stored
	? JSON.parse(stored)
	: { locale: scenario.locale ?? null, calls: [] };
const save = () => sessionStorage.setItem(KEY, JSON.stringify(state));
window.__CF_CALLS__ = state.calls;

mockWindows('main');
mockIPC((cmd, payload) => {
	state.calls.push({ cmd, payload });
	save();
	switch (cmd) {
		case 'app_bootstrap':
			if (scenario.bootstrapError) throw scenario.bootstrapError;
			return { locale: state.locale, crashReportOptIn: false, route: 'login' };
		case 'set_locale':
			state.locale = (payload as { locale: string }).locale;
			save();
			return null;
		case 'plugin:path|resolve_directory':
			return LOG_DIR;
		default:
			return null; // window commands, opener and event listeners
	}
});
