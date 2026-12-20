<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		text,
		class: className,
		...restProps
	}: HTMLAttributes<HTMLDivElement> & {
		/** What went wrong and what to do, in plain words. */
		text: string;
	} = $props();
</script>

<!--
	An error in Simple view: an icon, a thick edge in the danger color and body-colored text, never
	red text. No live role: a caller that needs one passes role="alert".
-->
<div
	class={[
		'flex items-start gap-3 wrap-anywhere border-l-6 border-danger bg-danger-wash px-4 py-3 font-semibold text-secondary',
		className
	]}
	{...restProps}
>
	<CircleAlertIcon class="mt-0.5 size-7 shrink-0 text-danger" aria-hidden="true" />
	<p class="min-w-0">{text}</p>
</div>
