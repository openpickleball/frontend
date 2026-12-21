<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import { resolve } from '$app/paths';

	/** Extra classes, such as the Simple header's 44px height (frontend#764). */
	let { class: className = undefined }: { class?: ClassValue } = $props();
</script>

<!-- eslint-disable local/no-arbitrary-tailwind-values -- optical nudge in em so the wordmark lines up with the page edge; leading-none keeps the header height -->
<a
	href={resolve('/')}
	class={[
		'-mr-[0.1em] inline-flex items-center gap-3 font-display text-lg leading-none tracking-widest',
		className
	]}
>
	<span class="mark size-6" aria-hidden="true"></span>
	<!-- In a narrow header (the top bar is a container) only the mark shows, so large text still fits; the name stays for a screen reader. -->
	<span class="@max-xs:sr-only">OPEN</span>
</a>
<!-- eslint-enable local/no-arbitrary-tailwind-values -->
