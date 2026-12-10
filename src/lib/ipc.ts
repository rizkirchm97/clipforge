import { invoke as tauriInvoke } from '@tauri-apps/api/core';

/** Mirrors Rust `AppError`. `code` is a stable contract mapped to the i18n key `error_<code>`. */
export type AppError = { code: string; message: string };

export function toAppError(err: unknown): AppError {
	if (typeof err === 'object' && err !== null) {
		const { code, message } = err as Partial<AppError>;
		if (typeof code === 'string' && typeof message === 'string') return { code, message };
	}
	if (err instanceof Error) return { code: 'unknown', message: err.message };
	return { code: 'unknown', message: String(err) };
}

export function errorMessageKey(code: string, available: ReadonlySet<string>): string {
	const key = `error_${code}`;
	return available.has(key) ? key : 'error_unknown';
}

/** Typed `invoke` that always rejects with an `AppError`. */
export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
	try {
		return await tauriInvoke<T>(cmd, args);
	} catch (err) {
		throw toAppError(err);
	}
}

export type Route = 'login' | 'onboarding' | 'workspace';
export type Bootstrap = { locale: string | null; crashReportOptIn: boolean; route: Route };

export const appBootstrap = () => invoke<Bootstrap>('app_bootstrap');
