<script lang="ts">
	import { changeLocale } from '#lib/locale.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale, isLocale } from '#lib/paraglide/runtime.js';

	const options = [
		{ value: 'id', label: m.language_id() },
		{ value: 'en', label: m.language_en() }
	];
</script>

<!-- Temporary switcher until the settings screen exists. -->
<label>
	{m.language_label()}
	<select
		value={getLocale()}
		onchange={(e) => isLocale(e.currentTarget.value) && changeLocale(e.currentTarget.value)}
	>
		{#each options as o (o.value)}
			<option value={o.value}>{o.label}</option>
		{/each}
	</select>
</label>
