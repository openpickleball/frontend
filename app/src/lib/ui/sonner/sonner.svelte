<script lang="ts">
	import { onMount } from 'svelte';
	import { WIDE_QUERY, toastPlacement } from './position.js';
	import { Toaster as Sonner, type ToasterProps as SonnerProps } from 'svelte-sonner';
	import LoaderCircleIcon from '@lucide/svelte/icons/loader-circle';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import OctagonXIcon from '@lucide/svelte/icons/octagon-x';
	import InfoIcon from '@lucide/svelte/icons/info';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';

	let { ...restProps }: SonnerProps = $props();

	// Below 1024px toasts sit above the tab bar. From 1024px they go bottom right.
	let wide = $state(false);
	onMount(() => {
		const query = window.matchMedia(WIDE_QUERY);
		const sync = () => (wide = query.matches);
		sync();
		query.addEventListener('change', sync);
		return () => query.removeEventListener('change', sync);
	});
	const placement = $derived(toastPlacement(wide));

	// Sonner's button is 24px tall with 12px text (frontend#930). These are pills like our Button,
	// in the toast's inverted colors. `!` wins over Sonner's own unlayered styles. The calc() sizes
	// slide with the root text size, from the default to 200%:
	// - height 44px to 56px, never under 44px for smaller text, and text 16px to 28px. Text at the full 32px, or a button
	//   88px tall, would push a toast off the top of a 320 x 568 phone.
	// - side padding 16px to 8px, so "Set up two-factor" stays on one line there.
	// The focus ring is the toast's text color, since the app's ring is the toast's own color.
	// In a narrow toast a button under the text fills its row.
	const button =
		'h-auto! min-h-[calc(max(44px,0.75rem+32px))]! max-w-full shrink! justify-center rounded-3xl! border! border-solid! px-[calc(24px-0.5rem)]! py-1! text-center text-[length:calc(0.75rem+4px)]! leading-tight! font-semibold! focus-visible:shadow-none! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-primary! @max-3xs:grow';
</script>

<!--
  Toasts are inverted pills (secondary on primary). The tokens follow color-scheme on the root, so
  no theme prop is needed. See position.ts for where they go.

  Long toasts and large text (frontend#927):
  - The radius is in px, like Sonner's padding. A one-line toast is under 64px, so it is still a
    pill. A taller one is a rounded box whose corners stay clear of what is in it.
  - A button drops under the text when the text would get less than `basis-48`. Two buttons never
    fit beside it, so with a cancel button the text takes the whole row (`basis-full`).
  - The icon's box grows with the icon, so the gap to the text stays.
  - While a pointer is over the toasts, Sonner fixes each to the height it measured before. The
    front one keeps `height: auto`, so text that takes more lines after that, as when the font
    arrives late, stays inside (frontend#960). The ones behind need the number to animate.
-->
<Sonner
	class="toaster group"
	position={placement.position}
	offset={placement.offset}
	mobileOffset={placement.mobileOffset}
	style="--normal-bg: var(--color-secondary); --normal-text: var(--color-primary); --normal-border: var(--color-secondary); --border-radius: 32px;"
	toastOptions={{
		classes: {
			toast:
				'font-body! text-base! font-medium! has-data-button:@container has-data-button:flex-wrap has-data-button:gap-1.5! has-data-cancel:*:data-content:basis-full! data-[front=true]:data-[expanded=true]:h-auto!',
			content: 'basis-48!',
			// With two buttons, the cancel button's auto margin keeps the pair at the end.
			actionButton: `${button} border-primary! bg-primary! text-secondary! hover:opacity-90 [[data-cancel]+&]:ml-0!`,
			cancelButton: `${button} border-field! bg-transparent! text-primary! hover:border-primary!`,
			icon: 'size-4!',
			// Sonner paints the description a fixed gray (#3f3f3f), which is 1.7:1 on the dark
			// toast in the ivory theme. Inherit the toast's text token instead.
			description: 'text-inherit!'
		}
	}}
	{...restProps}
>
	{#snippet loadingIcon()}
		<LoaderCircleIcon class="size-4 animate-spin" />
	{/snippet}
	{#snippet successIcon()}
		<CircleCheckIcon class="size-4" />
	{/snippet}
	{#snippet errorIcon()}
		<OctagonXIcon class="size-4" />
	{/snippet}
	{#snippet infoIcon()}
		<InfoIcon class="size-4" />
	{/snippet}
	{#snippet warningIcon()}
		<TriangleAlertIcon class="size-4" />
	{/snippet}
</Sonner>
