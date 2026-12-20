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
		'flex min-w-0 flex-wrap items-start gap-3 wrap-break-word border-l-6 border-danger bg-danger-wash px-simple-inline py-3 font-semibold text-secondary',
		className
	]}
	{...restProps}
>
	<CircleAlertIcon class="mt-0.5 size-7 shrink-0 text-danger" aria-hidden="true" />
	<!-- Like SimpleButton: the text moves under the icon before a word breaks. -->
	<p class="max-w-full grow basis-0">{text}</p>
</div>
