<script lang="ts">
	import { CircleAlert } from '@lucide/svelte';
	import type { AppError } from '#lib/ipc.js';
	import { errorText } from '#lib/locale.js';
	import { m } from '#lib/paraglide/messages.js';

	let { error }: { error: AppError } = $props();
</script>

<!-- "Open log folder" lands in Task 10. -->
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
	</section>
</main>
