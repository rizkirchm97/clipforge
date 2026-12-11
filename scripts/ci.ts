// The whole CI gate, run the same way locally (`bun run ci:local`) and in GitHub Actions.
// Stops at the first failing step. On Linux run it under `xvfb-run` (the E2E step opens a window).
import { spawnSync } from 'node:child_process';

// CI_PROFILE=light (macOS in GitHub Actions, to save quota): static checks and unit tests only.
const light = process.env.CI_PROFILE === 'light';

const steps: [name: string, cmd: string][] = [
	// tauri-build (cargo build/clippy/test) needs the FFmpeg sidecars of this OS in src-tauri/binaries/.
	['ffmpeg sidecars', 'bun run ffmpeg:fetch'],
	['rustfmt', 'cargo fmt --all --check'],
	['clippy', 'cargo clippy --workspace --all-targets -- -D warnings'],
	['cargo test', 'cargo test --workspace'],
	['cargo deny', 'cargo deny check'],
	['svelte-check', 'bun run check'],
	['vitest', 'bun run test'],
	['prettier', 'bun run lint'],
	['npm licenses', 'bun run lint:licenses'],
	['no backdrop-filter', 'bun run lint:css'],
	...(light
		? []
		: ([
				[
					'playwright',
					`bun run test:ui${process.env.CI && process.platform !== 'win32' ? ' --update-snapshots=missing' : ''}`
				],
				['release build', 'bun run tauri build --no-bundle'],
				// macOS has no WebDriver for WKWebView. CI_SKIP_E2E: the GitHub Windows runner's WebView2
				// never opens its DevTools port (tauri-apps/tauri#10670); Windows E2E runs locally instead.
				...(process.platform === 'darwin' || process.env.CI_SKIP_E2E
					? []
					: [['e2e', 'bun run test:e2e']])
			] as [string, string][]))
];

for (const [name, cmd] of steps) {
	console.log(`\n=== ${name}: ${cmd}`);
	const started = Date.now();
	const { status } = spawnSync(cmd, { stdio: 'inherit', shell: true });
	if (status !== 0) {
		console.error(`\n✖ ${name} failed (exit ${status})`);
		process.exit(status ?? 1);
	}
	console.log(`✓ ${name} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
}
console.log('\nAll CI steps passed.');
