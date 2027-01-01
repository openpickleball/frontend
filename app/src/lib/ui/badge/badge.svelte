<script lang="ts" module>
	import type { VariantProps } from 'tailwind-variants/lite';
	import { cn, tv, type WithElementRef } from '#lib/ui/utils.js';

	// High contrast mode drops the dot's fill and the pending dot's ring, so there they are a system
	// color and a border.
	/* eslint-disable local/no-arbitrary-tailwind-values -- system colors for high contrast mode (frontend#1040); Tailwind has no classes for them */
	export const badgeVariants = tv({
		// Outline pill with a dot. Status always names itself in text, so color is never the only signal.
		base: 'inline-flex h-6 w-fit shrink-0 items-center gap-2 rounded-full border border-current pr-3 pl-2.5 text-sm font-medium whitespace-nowrap before:size-2 before:rounded-full before:bg-current forced-colors:before:bg-[CanvasText]',
		variants: {
			variant: {
				// Neutral and dashed with a hollow dot.
				pending:
					'border-dashed text-pending before:bg-transparent before:ring-1 before:ring-current before:ring-inset forced-colors:before:border forced-colors:before:border-[CanvasText] forced-colors:before:bg-transparent',
				confirmed: 'text-confirmed',
				disputed: 'text-disputed',
				voided: 'text-voided before:h-0.5 before:w-2',
				// Asks something of the player, such as "Needs your confirmation".
				warning: 'text-warning',
				neutral: 'text-muted before:hidden',
				// Dashed and neutral, with no dot: marks content as an example.
				outline: 'border-dashed border-field text-muted before:hidden'
			}
		},
		defaultVariants: {
			variant: 'neutral'
		}
	});

	/* eslint-enable local/no-arbitrary-tailwind-values */

	export type BadgeVariant = VariantProps<typeof badgeVariants>['variant'];
</script>

<script lang="ts">
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		href,
		class: className,
		variant = 'neutral',
		children,
		...restProps
	}: WithElementRef<HTMLAnchorAttributes> & {
		variant?: BadgeVariant;
	} = $props();
</script>

<svelte:element
	this={href ? 'a' : 'span'}
	bind:this={ref}
	data-slot="badge"
	{href}
	class={cn(badgeVariants({ variant }), className)}
	{...restProps}
>
	{@render children?.()}
</svelte:element>
