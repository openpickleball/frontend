<script lang="ts" module>
	import type { VariantProps } from 'tailwind-variants/lite';
	import { cn, tv, type WithElementRef } from '#lib/ui/utils.js';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	// A label wraps rather than running past the screen edge with large text (frontend#862). In a
	// narrow `@container`, as large text on a phone makes one, a button gets a smaller radius and
	// less side padding, so a label on several lines draws a rounded box, not a tall oval.
	export const buttonVariants = tv({
		base: "inline-flex max-w-full shrink-0 items-center justify-center gap-2.5 rounded-full border border-transparent text-center font-semibold transition-colors select-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
		variants: {
			variant: {
				// The site call to action: solid text color on the page color.
				default: 'bg-secondary text-primary hover:bg-muted',
				// border-field, not border-line: the faint line color is hard to see on ivory. On hover the
				// border takes the text color: a surface background is nearly invisible in black.
				outline: 'border-field text-secondary hover:border-secondary',
				// Outline in the danger color. Use destructive-solid only inside a confirm dialog.
				destructive: 'border-current text-danger hover:bg-danger-wash',
				'destructive-solid': 'bg-danger text-primary hover:bg-danger/90',
				ghost: 'px-1 font-medium text-secondary hover:text-muted',
				link: 'px-0 font-semibold text-secondary underline underline-offset-4 hover:text-muted'
			},
			size: {
				default: 'min-h-12 px-7 py-3 text-base @max-3xs:rounded-3xl @max-3xs:px-4',
				sm: 'min-h-10 px-4 py-2 text-base @max-3xs:rounded-3xl',
				// Never clamped to its wrapper, which may be sized by this button alone.
				icon: 'size-9 max-w-none p-0',
				// A link inside a sentence: wraps with the text and takes its size.
				inline: 'inline min-h-0 p-0 text-base whitespace-normal',
				// Simple view's large button (frontend#758): full width, 64px or more at the default
				// text size, the label left-aligned and wrapping. Every size is in rem, so it grows with
				// the text, except the side padding (`px-simple-inline`), which stops at 20px. The icon
				// and label wrap onto two lines before a word breaks, and a word breaks only when it
				// alone is wider than the button (`wrap-break-word`, not `wrap-anywhere`, so the label
				// keeps its longest word's width).
				large:
					"min-h-16 w-full min-w-0 flex-wrap justify-start gap-3 rounded-2xl border-3 px-simple-inline py-3 text-left text-simple whitespace-normal wrap-break-word [&_svg:not([class*='size-'])]:size-7"
			}
		},
		compoundVariants: [
			{
				variant: ['ghost', 'link'],
				size: ['default', 'sm'],
				class: 'min-h-0 px-1 py-1 @max-3xs:px-1'
			},
			// Large buttons have a border in the text color, filled or not.
			{ variant: 'default', size: 'large', class: 'border-secondary' },
			{ variant: 'outline', size: 'large', class: 'border-secondary hover:bg-surface' }
		],
		defaultVariants: {
			variant: 'default',
			size: 'default'
		}
	});

	export type ButtonVariant = VariantProps<typeof buttonVariants>['variant'];
	export type ButtonSize = VariantProps<typeof buttonVariants>['size'];

	export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
		WithElementRef<HTMLAnchorAttributes> & {
			variant?: ButtonVariant;
			size?: ButtonSize;
		};
</script>

<script lang="ts">
	let {
		class: className,
		variant = 'default',
		size = 'default',
		ref = $bindable(null),
		href = undefined,
		type = 'button',
		disabled,
		children,
		...restProps
	}: ButtonProps = $props();
</script>

{#if href}
	<!-- The caller resolves the link: pass href={resolve(...)} for app routes. -->
	<!-- eslint-disable svelte/no-navigation-without-resolve -->
	<a
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		href={disabled ? undefined : href}
		aria-disabled={disabled}
		role={disabled ? 'link' : undefined}
		tabindex={disabled ? -1 : undefined}
		{...restProps}
	>
		{@render children?.()}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		{type}
		{disabled}
		{...restProps}
	>
		{@render children?.()}
	</button>
{/if}
