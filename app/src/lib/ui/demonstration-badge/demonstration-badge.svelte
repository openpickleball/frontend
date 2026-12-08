<script lang="ts">
	import { badgeVariants } from '#lib/ui/badge/index.js';
	import { Popover, PopoverContent, PopoverTrigger } from '#lib/ui/popover/index.js';
	import { cn } from '#lib/ui/utils.js';

	// The one Demonstration label of a section (frontend#533): the badge is a button that opens a
	// short explanation, on the same Popover the InfoPopover uses, so a tap, click, Enter or Space
	// opens it and Escape or a tap outside closes it.
	let {
		text = 'These numbers are for trying things out while the rating method is being built.',
		class: className
	}: {
		/** What the popover says. */
		text?: string;
		class?: string;
	} = $props();
</script>

<Popover>
	<!-- The badge is 24px tall: the pseudo-element grows the tap area to 44px without moving it. -->
	<PopoverTrigger
		aria-label="Demonstration, what this means"
		data-slot="demonstration-badge"
		class={cn(
			badgeVariants({ variant: 'outline' }),
			'relative cursor-pointer hover:text-secondary after:absolute after:-inset-y-2.5 after:inset-x-0',
			className
		)}
	>
		Demonstration
	</PopoverTrigger>
	<PopoverContent role="dialog" aria-label="Demonstration, what this means" side="bottom">
		<p class="text-muted">{text}</p>
	</PopoverContent>
</Popover>
