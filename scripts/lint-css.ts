// Fails when `backdrop-filter` appears anywhere under src/ (Design System §7: no blur over <video>).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function* files(dir: string): Generator<string> {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) yield* files(path);
		else yield path;
	}
}

const root = process.argv[2] ?? 'src';
const hits: string[] = [];
for (const path of files(root)) {
	readFileSync(path, 'utf8')
		.split('\n')
		.forEach((line, i) => {
			if (line.includes('backdrop-filter')) hits.push(`${path}:${i + 1}`);
		});
}

if (hits.length > 0) {
	console.error(`backdrop-filter is forbidden (Design System §7):\n${hits.join('\n')}`);
	process.exit(1);
}
console.log(`lint:css ok (${root})`);
