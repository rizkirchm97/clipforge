/// <reference types="@wdio/globals/types" />
// E2E against the real debug build through tauri-driver (Windows + Linux; macOS has no WebDriver
// for WKWebView). Setup once: `cargo install --locked tauri-driver@2.2.0`; Linux also needs
// WebKitWebDriver (package webkit2gtk-driver). Run: `bun run test:e2e`.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { connect } from 'node:net';
import path from 'node:path';
import { download } from 'edgedriver';

if (process.platform === 'darwin') {
	console.log('E2E skipped: macOS has no WebDriver for WKWebView (see docs/smoke/foundation.md).');
	process.exit(0);
}

// Workers re-load this file: reuse the launcher's folder instead of making a new one.
const dataDir =
	process.env.CLIPFORGE_DATA_DIR ?? mkdtempSync(path.join(tmpdir(), 'clipforge-e2e-'));
process.env.CLIPFORGE_DATA_DIR = dataDir;
// Keep WebView2's profile (where msedgedriver looks for DevToolsActivePort) inside the temp data dir.
if (process.platform === 'win32')
	process.env.WEBVIEW2_USER_DATA_FOLDER = path.join(dataDir, 'webview2');
const isWindows = process.platform === 'win32';
const app = path.resolve('target/debug', isWindows ? 'clipforge.exe' : 'clipforge');

// shortcut: reads the installed WebView2 version from its default folder; pass WEBVIEW2_VERSION
// when the runtime lives elsewhere.
function webView2Version(): string {
	if (process.env.WEBVIEW2_VERSION) return process.env.WEBVIEW2_VERSION;
	const dir = 'C:/Program Files (x86)/Microsoft/EdgeWebView/Application';
	const version = readdirSync(dir).find((d) => /^\d+\.\d+\.\d+\.\d+$/.test(d));
	if (!version) throw new Error(`No WebView2 runtime found in ${dir}`);
	return version;
}

let tauriDriver: ChildProcess | undefined;

async function waitForPort(port: number, timeoutMs = 15_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const open = await new Promise<boolean>((resolve) => {
			const socket = connect(port, '127.0.0.1')
				.once('connect', () => resolve(socket.end() && true))
				.once('error', () => resolve(false));
		});
		if (open) return;
		await new Promise((r) => setTimeout(r, 200));
	}
	throw new Error(`tauri-driver did not listen on port ${port}`);
}

export const config: WebdriverIO.Config = {
	runner: 'local',
	hostname: '127.0.0.1',
	port: 4444,
	specs: ['./tests/e2e/**/*.e2e.ts'],
	maxInstances: 1,
	capabilities: [{ 'tauri:options': { application: app } } as WebdriverIO.Capabilities],
	framework: 'mocha',
	reporters: ['spec'],
	mochaOpts: { ui: 'bdd', timeout: 60_000 },
	logLevel: 'error',

	// msedgedriver must match the WebView2 runtime exactly; download the matching one.
	onPrepare: async () => {
		if (isWindows) process.env.CLIPFORGE_NATIVE_DRIVER = await download(webView2Version());
	},
	beforeSession: async () => {
		const native = process.env.CLIPFORGE_NATIVE_DRIVER;
		tauriDriver = spawn(
			path.resolve(homedir(), '.cargo', 'bin', isWindows ? 'tauri-driver.exe' : 'tauri-driver'),
			native ? ['--native-driver', native] : [],
			{ stdio: [null, process.stdout, process.stderr] }
		);
		await waitForPort(4444);
	},
	// kill() leaves msedgedriver running on Windows: end the whole process tree.
	afterSession: () => {
		if (!tauriDriver?.pid) return;
		if (isWindows) spawnSync('taskkill', ['/pid', String(tauriDriver.pid), '/T', '/F']);
		else tauriDriver.kill();
	},
	// CI uploads the data dir (logs, crash reports) when E2E fails, so keep it there.
	onComplete: () => {
		if (!process.env.CI) rmSync(dataDir, { recursive: true, force: true });
	}
};
