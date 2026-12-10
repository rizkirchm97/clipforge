<script lang="ts">
	import type { AppError } from '#lib/ipc.js';

	let { error }: { error: AppError } = $props();
</script>

<!-- Styled with tokens in Task 7, text moves to i18n in Task 8, "open log folder" lands in Task 10. -->
<main role="alert">
	<h1>Gagal memulai ClipForge</h1>
	<p>Kode error: <code>{error.code}</code></p>
	<p>{error.message}</p>
</main>
