<script lang="ts">
	import { untrack, type ComponentProps } from 'svelte';
	import { Late, LateProblem } from '#lib/ui/late/index.js';
	import { offlineQueue } from '../queue.svelte.js';
	import type QueueNotice from './queue-notice.svelte';

	/**
	 * `QueueNotice` for the root layout, without its code in the first download (frontend#863). It
	 * loads in the background. Once here it stays mounted, because it moves focus when its last match
	 * leaves. If it can't load while matches wait, a plain notice says they are still there.
	 */
	let {
		load = () => import('./queue-notice.svelte'),
		...props
	}: ComponentProps<typeof QueueNotice> & {
		/** Tests pass their own. */
		load?: () => Promise<typeof import('./queue-notice.svelte')>;
	} = $props();

	const notice = new Late(untrack(() => load));
	$effect(() => untrack(() => void notice.load()));

	const queue = $derived(props.queue ?? offlineQueue);
</script>

{#if notice.current}
	<notice.current {...props} />
{:else if notice.failed && (queue.unsent > 0 || queue.expired > 0)}
	<div class="pt-4">
		<LateProblem
			late={notice}
			title={queue.unsent > 0
				? "We couldn't load the matches waiting on this device."
				: "We couldn't load a notice about your matches."}
			text={queue.unsent > 0
				? 'They are still on this device. Check your connection, then try again.'
				: undefined}
		/>
	</div>
{/if}
