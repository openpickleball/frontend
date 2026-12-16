<script lang="ts" module>
	/** A link after a term's text, to a page on another site. It opens in a new tab. */
	export type InfoLink = { href: string; text: string };

	/** One term the popover explains, in a sentence or two, with an optional link after it. */
	export type InfoTerm = { term: string; text: string; link?: InfoLink };
</script>

<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { NEW_TAB } from '#lib/ui/legal.js';
	import { Popover, PopoverContent, PopoverTrigger } from '#lib/ui/popover/index.js';
	import { cn } from '#lib/ui/utils.js';

	// Our own code, as thin as it goes: an info button that opens the shadcn-svelte Popover. Bits UI
	// opens it on a tap, a click, Enter or Space, closes it on Escape or a tap outside, and moves
	// focus in and back to the button. It never opens on hover: most players are on a phone.
	let {
		label,
		terms,
		class: className
	}: {
		/** The button's name, which says what it explains, such as "What does disputed mean?". */
		label: string;
		/** What the popover says: each term in bold, then its sentence or two. */
		terms: InfoTerm[];
		class?: string;
	} = $props();

	let trigger = $state<HTMLElement | null>(null);

	/** The gap from the button to the popover, and from the popover to the screen edge. */
	const OFFSET = 4;
	const EDGE = 16;
	/** How close to the top the button may be scrolled: below the phone's top bar (64px). */
	const TOP = 80;

	/**
	 * The popover opens below its button, over the content it explains, not over the page heading.
	 * When there is no room below, Bits UI flips it above. Before that, scroll the page up just
	 * enough to make room, while the button stays on screen. Bits UI moves the popover back below
	 * as the page scrolls. With no page left to scroll, it stays above. A popover taller than the
	 * room it has is capped there and scrolls, so this measures all of its text, not the capped box.
	 */
	function makeRoomBelow(content: HTMLElement | null) {
		if (!trigger || !content) return;
		const rect = trigger.getBoundingClientRect();
		const height = content.scrollHeight + content.offsetHeight - content.clientHeight;
		// A few pixels to spare, so a popover that only just fits is not flipped by rounding.
		const short = rect.bottom + OFFSET + height + EDGE + 8 - window.innerHeight;
		const scroll = Math.min(short, rect.top - TOP);
		if (scroll > 0) window.scrollBy({ top: scroll, behavior: 'instant' });
	}

	let content = $state<HTMLElement | null>(null);

	function opened(event: Event) {
		makeRoomBelow(content);
		// A box that scrolls has to be a tab stop, or Safari's keyboard cannot reach it. Bits UI always
		// sets tabindex="-1" on the popover, over any prop, so it is set on the element.
		if (!content) return;
		content.tabIndex = 0;
		// Bits UI would focus the first link in it, after all the text, so a screen reader would skip
		// what the popover explains. The popover itself takes the focus, and a link is next on Tab.
		event.preventDefault();
		content.focus({ preventScroll: true });
	}
</script>

<Popover>
	<!--
		A 44px tap target (size-11) around a 20px icon. The negative margins take the extra space back,
		so the button sits beside a heading without making its line taller or pushing it away.
	-->
	<PopoverTrigger
		bind:ref={trigger}
		aria-label={label}
		data-slot="info-button"
		class={cn(
			'-my-3 -mr-3 -ml-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-secondary',
			className
		)}
	>
		<InfoIcon class="size-5" aria-hidden="true" />
	</PopoverTrigger>
	<PopoverContent
		bind:ref={content}
		role="dialog"
		aria-label={label}
		side="bottom"
		sideOffset={OFFSET}
		collisionPadding={EDGE}
		class="max-h-(--bits-popover-content-available-height) overflow-y-auto overscroll-contain"
		onOpenAutoFocus={opened}
	>
		<dl class="grid gap-4">
			{#each terms as item (item.term)}
				<div class="grid gap-1">
					<dt class="font-semibold">{item.term}</dt>
					<dd class="text-muted">
						{item.text}
						{#if item.link}
							<!-- eslint-disable svelte/no-navigation-without-resolve -- an off-site page, resolve() is for app routes -->
							<a
								href={item.link.href}
								target="_blank"
								rel="noopener"
								class="text-muted underline underline-offset-2 hover:text-secondary"
							>
								{item.link.text}<span class="sr-only">{NEW_TAB}</span>
							</a>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{/if}
					</dd>
				</div>
			{/each}
		</dl>
	</PopoverContent>
</Popover>
