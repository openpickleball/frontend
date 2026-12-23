<script lang="ts" module>
	import type { VariantProps } from 'tailwind-variants/lite';
	import { cn, tv } from '#lib/ui/utils.js';

	/**
	 * A toggle chip: a pill that is on or off, with `aria-pressed`. Off it is outlined, on it is
	 * filled like a checked Segmented pill. Pass a check icon that only shows when on
	 * (`hidden group-data-[state=on]/toggle:block`), so the state never rests on color alone.
	 */
	export const toggleVariants = tv({
		base: "group/toggle inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 text-base font-semibold whitespace-nowrap text-muted transition-colors outline-none select-none hover:text-secondary focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-45 data-[state=on]:border-secondary data-[state=on]:bg-secondary data-[state=on]:text-primary data-[state=on]:hover:text-primary [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
		variants: {
			variant: {
				default: 'border-transparent',
				outline: 'border-field'
			}
		},
		defaultVariants: {
			variant: 'outline'
		}
	});

	export type ToggleVariant = VariantProps<typeof toggleVariants>['variant'];
	export type ToggleVariants = VariantProps<typeof toggleVariants>;
</script>

<script lang="ts">
	import { Toggle as TogglePrimitive } from 'bits-ui';

	let {
		ref = $bindable(null),
		pressed = $bindable(false),
		class: className,
		variant = 'outline',
		...restProps
	}: TogglePrimitive.RootProps & {
		variant?: ToggleVariant;
	} = $props();
</script>

<TogglePrimitive.Root
	bind:ref
	bind:pressed
	data-slot="toggle"
	class={cn(toggleVariants({ variant }), className)}
	{...restProps}
/>
