<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		children,
		describedby,
		heading = $bindable(null)
	}: {
		title: string;
		children?: Snippet;
		/** The id of a line in the page that a screen reader hears with the title. */
		describedby?: string;
		/** The h1, so a page can move focus back to its title. */
		heading?: HTMLHeadingElement | null;
	} = $props();

	// The h1 takes focus when the page opens, so a screen reader starts at the title. Not when
	// something already has focus, such as a form's first error or the agreements notice. A
	// client navigation blurs the last page's focus first, so it lands here.
	$effect(() => {
		const focused = document.activeElement;
		if (!focused || focused === document.body) heading?.focus({ preventScroll: true });
	});
</script>

<!-- A Simple view page (frontend#758): the large body text, then the title, then the page. -->
<div class="grid min-w-0 gap-8 pt-4 text-simple wrap-anywhere">
	<h1
		bind:this={heading}
		tabindex="-1"
		aria-describedby={describedby}
		class="text-3xl font-semibold outline-none"
	>
		{title}
	</h1>
	{@render children?.()}
</div>
