import { defineConfig } from 'vitest/config';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			emitTsDeclarations: true,
			// Locale lives in SQLite settings (src/lib/locale.ts), not in the URL or a cookie.
			strategy: ['custom-clipforge', 'baseLocale']
		}),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// SPA for Tauri: every route is served by the fallback page (no server, no prerender).
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	// Tauri expects a fixed port and must not be hidden behind the Vite overlay of a busy port.
	// Cargo writes target/ (workspace root) and src-tauri/ is reloaded by Tauri itself; watching them
	// makes Vite hit EBUSY on files cargo is still writing.
	server: {
		port: 5173,
		strictPort: true,
		watch: { ignored: ['**/target/**', '**/src-tauri/**'] }
	},
	clearScreen: false,
	test: {
		expect: { requireAssertions: true },
		passWithNoTests: true,
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					// tokens.test.ts reads app.css?raw; with CSS disabled Vitest returns an empty string
					css: true,
					include: ['src/**/*.{test,spec}.{js,ts}', 'scripts/**/*.test.ts'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
