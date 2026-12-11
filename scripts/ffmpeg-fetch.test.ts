import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assetsFor, fetchAsset, parseSums, tripleFor, type Lock } from './ffmpeg-fetch';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('tripleFor', () => {
	it('maps every supported OS/arch to the Release triple', () => {
		expect(tripleFor('win32', 'x64')).toBe('x86_64-pc-windows-msvc');
		expect(tripleFor('linux', 'x64')).toBe('x86_64-unknown-linux-gnu');
		expect(tripleFor('darwin', 'arm64')).toBe('aarch64-apple-darwin');
		expect(tripleFor('darwin', 'x64')).toBe('x86_64-apple-darwin');
	});
	it('rejects targets that have no build', () => {
		expect(() => tripleFor('linux', 'arm64')).toThrow(/no FFmpeg build/);
	});
});

describe('assetsFor', () => {
	const lock: Lock = {
		repo: 'o/r',
		tag: 't',
		assets: {
			'ffmpeg-x86_64-pc-windows-msvc.exe': 'a',
			'ffprobe-x86_64-pc-windows-msvc.exe': 'b',
			'ffmpeg-x86_64-apple-darwin': 'c',
			'ffprobe-x86_64-apple-darwin': 'd'
		}
	};
	it('returns ffmpeg and ffprobe for one triple', () => {
		expect(assetsFor(lock, 'x86_64-apple-darwin')).toEqual([
			'ffmpeg-x86_64-apple-darwin',
			'ffprobe-x86_64-apple-darwin'
		]);
	});
	it('fails when the lock lacks the triple', () => {
		expect(() => assetsFor(lock, 'x86_64-unknown-linux-gnu')).toThrow(/not in the lock/);
	});
});

describe('parseSums', () => {
	it('keeps only the binaries from SHA256SUMS', () => {
		const text = `${'1'.repeat(64)}  ffmpeg-aarch64-apple-darwin\n${'2'.repeat(64)} *ffprobe-x86_64-pc-windows-msvc.exe\n${'3'.repeat(64)}  sources.tar.xz\n`;
		expect(parseSums(text)).toEqual({
			'ffmpeg-aarch64-apple-darwin': '1'.repeat(64),
			'ffprobe-x86_64-pc-windows-msvc.exe': '2'.repeat(64)
		});
	});
});

describe('fetchAsset', () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'cf-fetch-'));
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it('downloads and keeps a file whose checksum matches', async () => {
		const download = vi.fn(async () => new TextEncoder().encode('good'));
		expect(await fetchAsset('u/ffmpeg-x', sha('good'), dir, download)).toBe('downloaded');
		expect(readFileSync(join(dir, 'ffmpeg-x'), 'utf8')).toBe('good');
	});

	it('rejects a wrong checksum and leaves the old file alone', async () => {
		writeFileSync(join(dir, 'ffmpeg-x'), 'old');
		const download = async () => new TextEncoder().encode('evil');
		await expect(fetchAsset('u/ffmpeg-x', sha('good'), dir, download)).rejects.toThrow(
			/SHA256 mismatch/
		);
		expect(readFileSync(join(dir, 'ffmpeg-x'), 'utf8')).toBe('old');
		expect(existsSync(join(dir, 'ffmpeg-x.part'))).toBe(false);
	});

	it('does not download again when the file already matches', async () => {
		writeFileSync(join(dir, 'ffmpeg-x'), 'good');
		const download = vi.fn(async () => new TextEncoder().encode('good'));
		expect(await fetchAsset('u/ffmpeg-x', sha('good'), dir, download)).toBe('cached');
		expect(download).not.toHaveBeenCalled();
	});
});
