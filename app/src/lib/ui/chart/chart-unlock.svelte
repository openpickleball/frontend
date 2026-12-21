<script lang="ts" module>
	/** What an empty or sparse chart says, and what unlocks the rest. */
	export type ChartUnlockProps = {
		/** What there is now, in one sentence. */
		text: string;
		/** What unlocks the rest, in one sentence. */
		unlock?: string;
		/** A way to unlock it, such as Record a match. The caller resolves the address. */
		action?: { href: string; label: string };
		/** Community progress, the API's floor as sent, or null for none yet. */
		progress?: { atLeast: number | null };
	};
</script>

<script lang="ts">
	import { Button } from '#lib/ui/button/index.js';
	import { progressText } from './unlock.js';

	/**
	 * The empty and sparse states of a chart (frontend#787, "Data reality plan" in the backend's
	 * Insights plan): words only, no ghost chart. Progress is printed as sent.
	 */
	let { text, unlock, action, progress }: ChartUnlockProps = $props();
</script>

<div class="grid max-w-md justify-items-start gap-2" data-testid="chart-unlock">
	<p class="text-muted">{text}</p>
	{#if unlock}<p class="text-muted">{unlock}</p>{/if}
	{#if progress}<p class="text-sm text-muted">{progressText(progress.atLeast)}</p>{/if}
	{#if action}
		<Button variant="outline" size="sm" href={action.href} class="mt-2">{action.label}</Button>
	{/if}
</div>
