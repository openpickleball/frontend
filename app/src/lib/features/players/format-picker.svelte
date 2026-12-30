<script lang="ts">
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { cn } from '#lib/ui/utils.js';
	import type { FormatGroup, FormatPick } from './format-pick.svelte.js';

	/**
	 * The page's format picker (frontend#408): one segmented switcher, Doubles | Singles, which does
	 * not wrap. Its "Format" label is hidden from view (frontend#567), since the choices name
	 * themselves, and still names the group for a screen reader.
	 */
	let {
		pick,
		fixed = false,
		fixedHint = 'Partners are for doubles',
		class: className
	}: {
		pick: FormatPick;
		fixed?: boolean;
		/** Why Singles is off on a page with one format. */
		fixedHint?: string;
		/** Such as `mt-0` in a section, whose title has its own space under it. */
		class?: string;
	} = $props();

	const uid = $props.id();
	// A page with one format (Partners and Find even teams, doubles only) shows the other turned off, so the switcher
	// is in the same place and looks alike on every page (frontend#620).
	const GROUPS = $derived([
		{ value: 'doubles', label: 'Doubles' },
		{ value: 'singles', label: 'Singles', disabled: fixed, hint: fixedHint }
	]);
</script>

<!-- 8 below the title, like a group. The next section brings its own space. -->
<div class={cn('mt-8 grid justify-items-start gap-4', className)} data-testid="format-picker">
	<Segmented
		name="{uid}-format"
		label="Format"
		hideLabel
		options={GROUPS}
		bind:value={() => pick.group, (value) => (pick.group = value as FormatGroup)}
	/>
</div>
