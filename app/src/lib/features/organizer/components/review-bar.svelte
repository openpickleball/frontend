<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES, type ResultsPreview } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { BACK_TO_ORGANIZE } from '../copy.js';
	import { BAR_LABEL, CANCEL, NOTHING_TO_RECORD, leftOut, recordMatches } from '../review-copy.js';

	/**
	 * Record and Cancel, in view while the rows scroll. It sits above the tab bar where there is one.
	 * The page's scroll padding takes in its height, so no focused control and no scroll target
	 * ends up behind it (`layout.css`). When it and the tab bar would cover more than a third of the
	 * window, as with large text or a phone on its side, it scrolls with the page.
	 */
	let {
		preview,
		busy,
		closed,
		onrecord,
		oncancel
	}: {
		preview: ResultsPreview;
		/** A recording is out: neither button does anything. */
		busy: boolean;
		/** Nothing more can be sent: the way out takes the place of both buttons. */
		closed: boolean;
		onrecord: () => void;
		oncancel: () => void;
	} = $props();

	let bar = $state<HTMLDivElement | null>(null);
	let height = $state(0);
	let windowHeight = $state(0);
	let windowWidth = $state(0);
	/** How far above the window's edge it sits, which is the tab bar's height or 0. */
	const lift = $derived.by(() => {
		// The tab bar goes at a width, and grows with nothing else.
		void windowWidth;
		return bar ? parseFloat(getComputedStyle(bar).bottom) || 0 : 0;
	});
	const sticky = $derived(height > 0 && height + lift <= windowHeight / 3);

	$effect(() => {
		if (!sticky) return;
		const root = document.documentElement;
		root.style.setProperty('--review-bar-height', `${height}px`);
		return () => root.style.removeProperty('--review-bar-height');
	});
</script>

<svelte:window bind:innerHeight={windowHeight} bind:innerWidth={windowWidth} />

<!-- eslint-disable local/no-arbitrary-tailwind-values -- the padding adds the phone's own bottom inset -->
<div
	bind:this={bar}
	bind:offsetHeight={height}
	role="group"
	aria-label={BAR_LABEL}
	data-review-bar={sticky ? '' : undefined}
	class={[
		'bottom-(--bottom-bar) @container z-10 mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line bg-primary pt-2 pb-[calc(var(--spacing)*2+var(--bottom-inset))]',
		sticky && 'sticky'
	]}
>
	<!-- eslint-enable local/no-arbitrary-tailwind-values -->
	{#if !closed}
		<p class="min-w-0 text-base text-muted">
			{preview.recorded > 0 ? leftOut(preview.duplicates + preview.failed) : NOTHING_TO_RECORD}
		</p>
	{/if}
	<!-- Less side padding in a narrow bar, so both buttons fit on one line and the bar stays low. -->
	<div class="flex min-w-0 flex-wrap gap-2">
		{#if closed}
			<Button href={resolve(ROUTES.organizer)} variant="outline">{BACK_TO_ORGANIZE}</Button>
		{:else}
			{#if preview.recorded > 0}
				<Button onclick={onrecord} class="@max-md:px-4" aria-disabled={busy} aria-busy={busy}>
					{#if busy}<Spinner />{/if}
					{recordMatches(preview.recorded)}
				</Button>
			{/if}
			<Button onclick={oncancel} variant="outline" class="@max-md:px-4" aria-disabled={busy}>
				{CANCEL}
			</Button>
		{/if}
	</div>
</div>
