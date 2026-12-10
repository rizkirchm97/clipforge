<script lang="ts">
	import { onMount } from 'svelte';
	import { CircleAlert, FolderOpen } from '@lucide/svelte';
	import { appLogDir } from '@tauri-apps/api/path';
	import { openPath } from '@tauri-apps/plugin-opener';
	import type { AppError } from '#lib/ipc.js';
	import { errorText } from '#lib/locale.js';
	import { m } from '#lib/paraglide/messages.js';

	let { error }: { error: AppError } = $props();

	let logDir = $state<string | null>(null);
	onMount(async () => {
		// Path lookup can itself fail on a broken install; the screen must still render.
		logDir = await appLogDir().catch(() => null);
	});
</script>

<main class="flex h-full items-center justify-center p-6">
	<section
		role="alert"
		class="w-auth-card rounded-xl border border-subtle bg-panel p-6"
		aria-labelledby="startup-failed-title"
	>
		<div class="flex items-center gap-2 text-danger">
			<CircleAlert size={20} strokeWidth={1.75} aria-hidden="true" />
			<h1 id="startup-failed-title" class="text-title text-fg">{m.startup_failed_title()}</h1>
		</div>
		<p class="mt-3 text-muted">{errorText(error.code)}</p>
		<p class="mt-4 font-mono text-mono-sm text-faint tabular-nums">
			{m.startup_failed_code({ code: error.code })}
		</p>
		<p class="mt-1 font-mono text-mono-sm break-all text-faint">{error.message}</p>

		{#if logDir}
			<p class="mt-4 text-small text-muted">{m.startup_failed_logs()}</p>
			<p class="mt-1 font-mono text-mono-sm break-all text-fg">{logDir}</p>
			<button
				type="button"
				class="mt-4 inline-flex h-8 items-center gap-2 rounded-md border border-subtle bg-elevated px-3 text-fg transition-colors duration-[var(--duration-fast)] hover:border-accent"
				onclick={() => logDir && openPath(logDir)}
			>
				<FolderOpen size={16} strokeWidth={1.75} aria-hidden="true" />
				{m.open_log_folder()}
			</button>
		{/if}
	</section>
</main>
