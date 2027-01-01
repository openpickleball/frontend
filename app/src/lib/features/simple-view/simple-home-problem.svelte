<script lang="ts">
	import { loadFailedText } from '#lib/api/index.js';
	import { SimpleButton, SimpleError, SimplePage } from '#lib/ui/simple/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import UseStandardView from './use-standard-view.svelte';

	/**
	 * In place of Simple Home when its code didn't load, as Simple Home's own error looks. Home imports
	 * it with the page, so it needs nothing more from the network.
	 */
	let {
		retry
	}: {
		/** Loads the code again. This stays until it is here. */
		retry: () => Promise<unknown>;
	} = $props();

	let busy = $state(false);

	async function again() {
		if (busy) return;
		busy = true;
		await retry();
		busy = false;
	}
</script>

<SimplePage title="Hello">
	<SimpleError role="alert" text={loadFailedText('network', 'your Home')} />
	<SimpleButton
		variant="filled"
		icon={busy ? Spinner : undefined}
		aria-disabled={busy}
		aria-busy={busy}
		onclick={() => void again()}
	>
		Try again
	</SimpleButton>
	<UseStandardView />
</SimplePage>
