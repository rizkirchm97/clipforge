// `bun run ffmpeg:fetch [--all]`: download the FFmpeg sidecars named in src-tauri/binaries/ffmpeg.lock.json
// into src-tauri/binaries/ (Tauri externalBin naming: <name>-<target triple>[.exe]) and check each SHA256.
// The lock is written by `bun run ffmpeg:lock <tag>` (scripts/ffmpeg-lock.ts), which checks attestations.
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export type Lock = { repo: string; tag: string; assets: Record<string, string> };
type Download = (url: string) => Promise<Uint8Array>;

export const binDir = join(import.meta.dirname, '..', 'src-tauri', 'binaries');
export const lockPath = join(binDir, 'ffmpeg.lock.json');

const TRIPLES: Record<string, string> = {
	'win32-x64': 'x86_64-pc-windows-msvc',
	'linux-x64': 'x86_64-unknown-linux-gnu',
	'darwin-arm64': 'aarch64-apple-darwin',
	'darwin-x64': 'x86_64-apple-darwin'
};

export function tripleFor(platform: string, arch: string): string {
	const triple = TRIPLES[`${platform}-${arch}`];
	if (!triple) throw new Error(`no FFmpeg build for ${platform}-${arch}`);
	return triple;
}

export function assetsFor(lock: Lock, triple: string): string[] {
	const names = Object.keys(lock.assets).filter((n) =>
		n.replace(/\.exe$/, '').endsWith(`-${triple}`)
	);
	if (names.length !== 2) throw new Error(`${triple} is not in the lock (${lock.tag})`);
	return names.sort();
}

/** SHA256SUMS (sha256sum output) -> { binary name: sha256 }; other assets are dropped. */
export function parseSums(text: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const line of text.split('\n')) {
		const m = /^([0-9a-f]{64}) [ *](ff(?:mpeg|probe)-\S+)$/.exec(line.trim());
		if (m) out[m[2]] = m[1];
	}
	return out;
}

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

export const httpDownload: Download = async (url) => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	return new Uint8Array(await res.arrayBuffer());
};

/** Fetch one asset into dir. An existing file is only replaced by a download whose SHA256 matches. */
export async function fetchAsset(
	url: string,
	want: string,
	dir: string,
	download: Download = httpDownload
): Promise<'cached' | 'downloaded'> {
	const file = join(dir, basename(url));
	if (existsSync(file) && sha256(readFileSync(file)) === want) return 'cached';
	const data = await download(url);
	const got = sha256(data);
	if (got !== want)
		throw new Error(`${basename(url)}: SHA256 mismatch (expected ${want}, got ${got})`);
	mkdirSync(dir, { recursive: true });
	writeFileSync(`${file}.part`, data);
	renameSync(`${file}.part`, file);
	if (process.platform !== 'win32') chmodSync(file, 0o755);
	return 'downloaded';
}

export const releaseUrl = (lock: Pick<Lock, 'repo' | 'tag'>, name: string) =>
	`https://github.com/${lock.repo}/releases/download/${lock.tag}/${name}`;

async function main() {
	const lock: Lock = JSON.parse(readFileSync(lockPath, 'utf8'));
	const names = process.argv.includes('--all')
		? Object.keys(lock.assets).sort()
		: assetsFor(lock, tripleFor(process.platform, process.arch));
	for (const name of names) {
		const result = await fetchAsset(releaseUrl(lock, name), lock.assets[name], binDir);
		console.log(`${result.padEnd(10)} ${name}`);
	}
	console.log(`FFmpeg ${lock.tag}: ${names.length} file(s) in ${binDir}`);
}

if (import.meta.main) {
	main().catch((e) => {
		console.error(`✖ ${e instanceof Error ? e.message : e}`);
		process.exit(1);
	});
}
