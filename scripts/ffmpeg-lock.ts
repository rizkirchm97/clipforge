// `bun run ffmpeg:lock <tag>`: pin a clipforge-ffmpeg Release in src-tauri/binaries/ffmpeg.lock.json.
// Downloads every binary (SHA256 from the Release's SHA256SUMS), checks its build provenance with
// `gh attestation verify` (built by the repo's workflow from that tag), then writes the lock.
// Needs the GitHub CLI; only whoever updates the lock runs this. `ffmpeg:fetch` checks the pinned SHA256.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { binDir, fetchAsset, httpDownload, lockPath, parseSums, releaseUrl } from './ffmpeg-fetch';

const repo = 'rizkirchm97/clipforge-ffmpeg';
const tag = process.argv[2];
if (!tag?.startsWith('ffmpeg-')) {
	console.error('usage: bun run ffmpeg:lock ffmpeg-<version>-cf<n>');
	process.exit(1);
}

const sums = parseSums(
	new TextDecoder().decode(await httpDownload(releaseUrl({ repo, tag }, 'SHA256SUMS')))
);
const names = Object.keys(sums).sort();
if (names.length !== 8)
	throw new Error(`${tag}: expected 8 binaries in SHA256SUMS, got ${names.length}`);

for (const name of names) {
	await fetchAsset(releaseUrl({ repo, tag }, name), sums[name], binDir);
	const { status } = spawnSync(
		'gh',
		['attestation', 'verify', join(binDir, name), '-R', repo, '--source-ref', `refs/tags/${tag}`],
		{ stdio: ['ignore', 'ignore', 'inherit'] }
	);
	if (status !== 0) throw new Error(`${name}: attestation check failed`);
	console.log(`attested   ${name}`);
}

writeFileSync(lockPath, JSON.stringify({ repo, tag, assets: sums }, null, '\t') + '\n');
console.log(`Locked ${tag} in ${lockPath}`);
