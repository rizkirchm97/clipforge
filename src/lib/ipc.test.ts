import { describe, expect, it } from 'vitest';
import { errorMessageKey, toAppError } from './ipc';

describe('toAppError', () => {
	it('keeps a well-formed AppError from Rust', () => {
		expect(toAppError({ code: 'db', message: 'database error: locked' })).toEqual({
			code: 'db',
			message: 'database error: locked'
		});
	});

	it('normalizes strings and unknown shapes to code "unknown"', () => {
		expect(toAppError('boom')).toEqual({ code: 'unknown', message: 'boom' });
		expect(toAppError({ code: 42 })).toEqual({ code: 'unknown', message: '[object Object]' });
		expect(toAppError(new Error('oops'))).toEqual({ code: 'unknown', message: 'oops' });
	});
});

describe('errorMessageKey', () => {
	const available = new Set(['error_db', 'error_unknown']);

	it('maps a code to its i18n key', () => {
		expect(errorMessageKey('db', available)).toBe('error_db');
	});

	it('falls back to error_unknown when no message exists for the code', () => {
		expect(errorMessageKey('db_migration', available)).toBe('error_unknown');
	});
});
