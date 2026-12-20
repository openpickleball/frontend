<script lang="ts">
	import type { LucideIcon } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { Button } from '#lib/ui/button/index.js';

	let {
		variant = 'outline',
		icon: Icon,
		href,
		children,
		ref = $bindable(null),
		...restProps
	}: Omit<HTMLButtonAttributes & HTMLAnchorAttributes, 'children'> & {
		/** `filled` for the one main step on a page, `outline` for the rest. */
		variant?: 'filled' | 'outline';
		/** A Lucide icon before the label. Never alone: the label always shows. */
		icon?: LucideIcon;
		/** A link when set (pass `resolve(...)` for app routes), otherwise a button. */
		href?: string;
		/** The label, which names the button. */
		children: Snippet;
		ref?: HTMLElement | null;
	} = $props();
</script>

<!-- Simple view's large button (frontend#758): the large size of the app's Button. -->
<Button
	bind:ref
	{href}
	variant={variant === 'filled' ? 'default' : 'outline'}
	size="large"
	{...restProps}
>
	{#if Icon}<Icon aria-hidden="true" />{/if}
	<!-- At least its longest word wide, so it moves under the icon before a word breaks. -->
	<span class="max-w-full grow basis-0">{@render children()}</span>
</Button>
