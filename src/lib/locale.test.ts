import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import id from '../../messages/id.json';
import { detectLocale } from './locale';

describe('detectLocale', () => {
	it.each([
		[['id'], 'id'],
		[['id-ID', 'en-US'], 'id'],
		[['in-ID'], 'id'], // legacy code for Indonesian still sent by some systems
		[['en-US', 'id-ID'], 'en'],
		[['fr-FR'], 'en'],
		[[], 'en']
	])('%j -> %s', (languages, expected) => {
		expect(detectLocale(languages)).toBe(expected);
	});
});

describe('messages', () => {
	it('id and en define exactly the same keys', () => {
		expect(Object.keys(id).sort()).toEqual(Object.keys(en).sort());
	});

	it('defines the fallback error message', () => {
		expect(en).toHaveProperty('error_unknown');
	});
});
