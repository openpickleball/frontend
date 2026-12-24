<script lang="ts">
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import { untrack, type Snippet } from 'svelte';
	import { Button } from '#lib/ui/button/index.js';
	import { EDGE, fullHeight, makeRoomBelow, OFFSET } from './make-room.js';
	import Content from './popover-content.svelte';
	import Trigger from './popover-trigger.svelte';
	import Popover from './popover.svelte';

	// The Filter button of a section header and its panel, on Matches and Players.
	let {
		label,
		picks,
		children
	}: {
		/** The panel's name, such as "Filter matches". */
		label: string;
		/** What is picked now, such as "doubles,disputed". A change of it is a pick. */
		picks: string;
		/** The filters. */
		children: Snippet;
	} = $props();

	let trigger = $state<HTMLElement | null>(null);
	let content = $state<HTMLElement | null>(null);
	let padding = $state({ top: EDGE, right: EDGE, bottom: EDGE, left: EDGE });

	/**
	 * Keeps the panel clear of the top bar and the tab bar. The page's scroll padding (layout.css)
	 * says where they are: each bar and 8px more. Without a bar it is `auto`.
	 */
	function clearBars() {
		const style = getComputedStyle(document.documentElement);
		const past = (value: string) => Math.max(EDGE, (parseFloat(value) || 0) + 8);
		padding.top = past(style.scrollPaddingTop);
		padding.bottom = past(style.scrollPaddingBottom);
	}

	// A pick can change the page behind, which moves the button and makes the panel shorter. Until
	// the player takes over with a pointer or a wheel, the focused control stays in view. A panel
	// also gets shorter as the page scrolls, and that must not move it.
	let picked = false;
	let last = untrack(() => picks);
	$effect(() => {
		if (picks === last) return;
		last = picks;
		picked = true;
	});
	const takeOver = () => (picked = false);

	/** Scrolls the panel, never the page, to show the focused control and its focus ring. */
	function showFocused(panel: HTMLElement) {
		const focused = document.activeElement;
		if (!focused || focused === panel || !panel.contains(focused)) return;
		const room = parseFloat(getComputedStyle(panel).scrollPaddingTop) || 0;
		const top = panel.getBoundingClientRect().top + panel.clientTop;
		const rect = focused.getBoundingClientRect();
		const above = rect.top - room - top;
		const below = rect.bottom + room - (top + panel.clientHeight);
		if (above < 0) panel.scrollTop += above;
		else if (below > 0) panel.scrollTop += below;
	}

	$effect(() => {
		const panel = content;
		if (!panel) return;
		const observer = new ResizeObserver(() => {
			if (picked) showFocused(panel);
		});
		observer.observe(panel);
		return () => observer.disconnect();
	});

	/** Scrolls the page only when the whole panel fits neither above its button nor below it. */
	function opened() {
		if (!trigger || !content) return;
		const rect = trigger.getBoundingClientRect();
		const fitsAbove =
			rect.bottom <= window.innerHeight - padding.bottom &&
			rect.top - OFFSET - padding.top >= fullHeight(content);
		if (!fitsAbove) makeRoomBelow(trigger, content, padding.bottom);
	}
</script>

<svelte:window onwheelcapture={takeOver} onpointerdowncapture={takeOver} />

<Popover
	onOpenChange={(open) => {
		if (!open) return;
		takeOver();
		clearBars();
	}}
>
	<Trigger bind:ref={trigger}>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm">
				<SlidersHorizontalIcon aria-hidden="true" />
				Filter
			</Button>
		{/snippet}
	</Trigger>
	<!--
		w-80 is the most it takes, and Content keeps it inside the screen. Its padding is p-4 that stops
		growing at 16px (calc, so allowed), so large text has room on a 320px phone (frontend#937).
	-->
	<Content
		bind:ref={content}
		role="dialog"
		aria-label={label}
		align="end"
		sideOffset={OFFSET}
		collisionPadding={padding}
		class="w-80 p-[calc(min(1rem,16px))]"
		onOpenAutoFocus={opened}
	>
		{@render children()}
	</Content>
</Popover>
