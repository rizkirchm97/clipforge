<script lang="ts">
	import type { AppError } from '#lib/ipc.js';
	import { errorText } from '#lib/locale.js';
	import { m } from '#lib/paraglide/messages.js';

	let { error }: { error: AppError } = $props();
</script>

<!-- Styled in Task 9; "open log folder" lands in Task 10. -->
<main role="alert">
	<h1>{m.startup_failed_title()}</h1>
	<p>{errorText(error.code)}</p>
	<p>{m.startup_failed_code({ code: error.code })}</p>
	<p><code>{error.message}</code></p>
</main>
