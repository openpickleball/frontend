<script lang="ts">
	import { Segmented } from '#lib/ui/segmented/index.js';
	import type { DoublesFormat, FormatGroup, FormatPick } from './format-pick.svelte.js';

	/**
	 * The page's format picker (frontend#408): one segmented switcher per row, each of at most three
	 * short choices, so neither wraps. Row one is Singles | Doubles. Row two, "Division", shows while
	 * Doubles is picked on a page with the breakdown: Overall | Mixed | the player's own division,
	 * when their details have one.
	 */
	let { pick, fixed = false }: { pick: FormatPick; fixed?: boolean } = $props();

	const uid = $props.id();
	// A page with one format (Partners, doubles only) shows the other turned off, so the switcher
	// is in the same place and looks alike on every page (frontend#620).
	const GROUPS = $derived([
		{ value: 'doubles', label: 'Doubles' },
		{ value: 'singles', label: 'Singles', disabled: fixed, hint: 'Partners are for doubles' }
	]);
	const divisions = $derived([
		{ value: 'doubles', label: 'Overall' },
		{ value: 'mixed_doubles', label: 'Mixed' },
		...(pick.division === 'doubles_women' ? [{ value: pick.division, label: "Women's" }] : []),
		...(pick.division === 'doubles_men' ? [{ value: pick.division, label: "Men's" }] : [])
	]);
</script>

<!-- 8 below the title, like a group, and 4 between the rows, like fields. The next section brings
     its own space. -->
<div class="mt-8 grid justify-items-start gap-4" data-testid="format-picker">
	<Segmented
		name="{uid}-format"
		label="Format"
		options={GROUPS}
		bind:value={() => pick.group, (value) => (pick.group = value as FormatGroup)}
	/>
	{#if pick.group === 'doubles' && pick.breakdown}
		<Segmented
			name="{uid}-division"
			label="Division"
			options={divisions}
			bind:value={() => pick.format, (value) => (pick.doubles = value as DoublesFormat)}
		/>
	{/if}
</div>
