<script lang="ts">
	import { onMount } from 'svelte';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import { Copy, Minus, Square, X } from '@lucide/svelte';
	import { m } from '#lib/paraglide/messages.js';

	// Windows draws its own buttons (no native frame); macOS keeps traffic lights over the bar;
	// Linux keeps the native frame above this bar (decision 13).
	const os = navigator.userAgent.includes('Windows')
		? 'windows'
		: navigator.userAgent.includes('Mac')
			? 'macos'
			: 'linux';

	const appWindow = getCurrentWindow();
	let maximized = $state(false);

	onMount(() => {
		if (os !== 'windows') return;
		const sync = async () => (maximized = await appWindow.isMaximized());
		void sync();
		const unlisten = appWindow.onResized(sync);
		return () => void unlisten.then((fn) => fn());
	});

	const base =
		'flex h-full w-[46px] items-center justify-center text-muted transition-colors duration-[var(--duration-fast)] hover:text-fg';
	// Separate strings: two hover:bg-* utilities on one element resolve by CSS order, not intent.
	const buttonClass = `${base} hover:bg-elevated`;
	const closeClass = `${base} hover:bg-danger-strong`;
</script>

<header
	data-tauri-drag-region
	class="flex h-topbar shrink-0 items-center border-b border-subtle bg-panel select-none"
	class:pl-20={os === 'macos'}
	class:pl-4={os !== 'macos'}
>
	<span class="pointer-events-none flex items-center gap-2 text-heading text-fg">
		<span aria-hidden="true" class="text-accent-fg">◆</span>
		ClipForge
	</span>

	{#if os === 'windows'}
		<div class="ml-auto flex h-full">
			<button
				type="button"
				class={buttonClass}
				aria-label={m.window_minimize()}
				title={m.window_minimize()}
				onclick={() => appWindow.minimize()}
			>
				<Minus size={16} strokeWidth={1.75} />
			</button>
			<button
				type="button"
				class={buttonClass}
				aria-label={maximized ? m.window_restore() : m.window_maximize()}
				title={maximized ? m.window_restore() : m.window_maximize()}
				onclick={() => appWindow.toggleMaximize()}
			>
				{#if maximized}
					<Copy size={14} strokeWidth={1.75} />
				{:else}
					<Square size={14} strokeWidth={1.75} />
				{/if}
			</button>
			<button
				type="button"
				class={closeClass}
				aria-label={m.window_close()}
				title={m.window_close()}
				onclick={() => appWindow.close()}
			>
				<X size={16} strokeWidth={1.75} />
			</button>
		</div>
	{/if}
</header>
