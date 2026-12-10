import {
	assertIsLocale,
	defineCustomClientStrategy,
	isLocale,
	setLocale,
	type Locale
} from '#lib/paraglide/runtime.js';
import { m } from '#lib/paraglide/messages.js';
import { errorMessageKey, invoke } from './ipc.js';

/** First OS language decides: Indonesian (`id`, legacy `in`) → id, anything else → en. */
export function detectLocale(languages: readonly string[]): Locale {
	const primary = (languages[0] ?? '').toLowerCase().split('-')[0];
	return primary === 'id' || primary === 'in' ? 'id' : 'en';
}

let current: Locale | undefined;

// The locale lives in the SQLite `settings` table and is loaded by initLocale().
// Paraglide also calls setLocale on its own to sync a fallback, so this must not persist:
// saving happens only in changeLocale(), on an explicit user choice.
defineCustomClientStrategy('custom-clipforge', {
	getLocale: () => current,
	setLocale: (locale) => {
		current = assertIsLocale(locale);
	}
});

function apply(locale: Locale) {
	current = locale;
	document.documentElement.lang = locale;
}

/** Called once after bootstrap: use the saved locale, or detect and save the OS one. */
export async function initLocale(saved: string | null) {
	if (saved && isLocale(saved)) return apply(saved);
	const detected = detectLocale(navigator.languages);
	apply(detected);
	await invoke('set_locale', { locale: detected });
}

/** Startup failed, nothing can be saved: still show text in the OS language. */
export const useDetectedLocale = () => apply(detectLocale(navigator.languages));

/** Saves the choice, then Paraglide reloads the document so every text re-renders. */
export async function changeLocale(locale: Locale) {
	await invoke('set_locale', { locale });
	await setLocale(locale);
}

const messages = m as unknown as Record<string, () => string>;
const messageKeys = new Set(Object.keys(messages));

/** Localized text for an `AppError` code; unknown codes get `error_unknown`. */
export const errorText = (code: string) => messages[errorMessageKey(code, messageKeys)]();
