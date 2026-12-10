<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans';
	import '@fontsource-variable/jetbrains-mono';
	import '../app.css';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { appBootstrap, toAppError, type AppError } from '#lib/ipc.js';
	import { initLocale, useDetectedLocale } from '#lib/locale.js';
	import TitleBar from '#lib/components/TitleBar.svelte';
	import StartupFailure from '#lib/components/StartupFailure.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let ready = $state(false);
	let failure = $state<AppError | null>(null);

	onMount(async () => {
		try {
			const boot = await appBootstrap();
			await initLocale(boot.locale);
			await goto(`/${boot.route}`, { replaceState: true });
			ready = true;
		} catch (err) {
			useDetectedLocale();
			failure = toAppError(err);
		}
	});
</script>

<div class="flex h-screen flex-col overflow-hidden">
	<!-- Nothing that renders text may mount before the locale is known (see locale.ts). -->
	{#if failure || ready}
		<TitleBar />
		<div class="min-h-0 flex-1 overflow-auto">
			{#if failure}
				<StartupFailure error={failure} />
			{:else}
				{@render children()}
			{/if}
		</div>
	{/if}
</div>
