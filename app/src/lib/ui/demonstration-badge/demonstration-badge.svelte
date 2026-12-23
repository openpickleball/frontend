<script lang="ts">
	import { badgeVariants } from '#lib/ui/badge/index.js';
	import { Popover, PopoverContent, PopoverTrigger } from '#lib/ui/popover/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { DEMONSTRATION_LABEL, DEMONSTRATION_TEXT, OWN_DEMONSTRATION_TEXT } from './text.js';

	// The one Demonstration label of a section (frontend#533): the badge is a button that opens a
	// short explanation, on the same Popover the InfoPopover uses, so a tap, click, Enter or Space
	// opens it and Escape or a tap outside closes it.
	let {
		yours = false,
		label = DEMONSTRATION_LABEL,
		text = yours ? OWN_DEMONSTRATION_TEXT : DEMONSTRATION_TEXT,
		class: className
	}: {
		/**
		 * The label is beside the signed-in player's own ratings, so the popover may say "your". Leave
		 * it out for another player's, a list, a chart, the preview, or a page not known to be yours.
		 */
		yours?: boolean;
		/** The word on the badge, also in both names. */
		label?: string;
		/** What the popover says, over `yours`. */
		text?: string;
		class?: string;
	} = $props();

	const name = $derived(`${label}, what this means`);
</script>

<Popover>
	<!-- The badge is 24px tall: the pseudo-element grows the tap area to 44px without moving it. -->
	<PopoverTrigger
		aria-label={name}
		data-slot="demonstration-badge"
		class={cn(
			badgeVariants({ variant: 'outline' }),
			'relative cursor-pointer hover:text-secondary after:absolute after:-inset-y-2.5 after:inset-x-0',
			className
		)}
	>
		{label}
	</PopoverTrigger>
	<!-- With large text it is no wider than the screen. A text taller than its room scrolls, by keyboard
	     too, because the popover takes the focus. -->
	<PopoverContent
		role="dialog"
		aria-label={name}
		side="bottom"
		class="max-h-(--bits-popover-content-available-height) max-w-(--bits-popover-content-available-width) overflow-y-auto overscroll-contain"
	>
		<p class="text-muted">{text}</p>
	</PopoverContent>
</Popover>
