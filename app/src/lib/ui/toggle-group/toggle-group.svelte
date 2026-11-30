<script lang="ts" module>
	import { getContext, setContext } from 'svelte';
	import type { ToggleVariants } from '#lib/ui/toggle/index.js';

	type ToggleGroupContext = ToggleVariants;

	export function setToggleGroupCtx(props: ToggleGroupContext) {
		setContext('toggleGroup', props);
	}

	export function getToggleGroupCtx() {
		return getContext<ToggleGroupContext>('toggleGroup');
	}
</script>

<script lang="ts">
	import { ToggleGroup as ToggleGroupPrimitive } from 'bits-ui';
	import { cn } from '#lib/ui/utils.js';

	/**
	 * A row of toggle chips that wrap. With `type="multiple"` each chip is a button with
	 * `aria-pressed`, and the arrow keys move between them. Name the group with `aria-label` or
	 * `aria-labelledby`.
	 */
	let {
		ref = $bindable(null),
		value = $bindable(),
		class: className,
		variant = 'outline',
		...restProps
	}: ToggleGroupPrimitive.RootProps & ToggleVariants = $props();

	setToggleGroupCtx({
		get variant() {
			return variant;
		}
	});
</script>

<!--
Discriminated Unions + Destructing (required for bindable) do not
get along, so we shut typescript up by casting `value` to `never`.
-->
<ToggleGroupPrimitive.Root
	bind:value={value as never}
	bind:ref
	data-slot="toggle-group"
	class={cn('flex flex-wrap items-center gap-2', className)}
	{...restProps}
/>
