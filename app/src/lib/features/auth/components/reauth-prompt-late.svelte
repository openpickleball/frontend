<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { Late } from '#lib/ui/late/index.js';
	import { reauthPrompt } from '../reauth.svelte.js';
	import { session } from '../session.svelte.js';

	/**
	 * `ReauthPrompt` for the root layout, without its code in the first download (frontend#863). The
	 * code loads in the background once a player is signed in, so a page left open across a deploy
	 * still has it, or when a call asks. When it can't load, the player hears why and the call ends as
	 * if they had cancelled, so nothing waits on a prompt that never shows.
	 */
	let {
		load = () => import('./reauth-prompt.svelte')
	}: {
		/** Tests pass their own. */
		load?: () => Promise<typeof import('./reauth-prompt.svelte')>;
	} = $props();

	const prompt = new Late(untrack(() => load));

	$effect(() => {
		if (session.isSignedIn) untrack(() => void prompt.load());
	});

	const asked = $derived(reauthPrompt.request?.id ?? null);
	$effect(() => {
		if (asked !== null) untrack(() => void open(asked));
	});

	async function open(id: number) {
		// The background load may be the try that fails, so an ask gets one of its own.
		if ((await prompt.load()) || (await prompt.load())) return;
		if (reauthPrompt.request?.id !== id) return;
		reauthPrompt.settle(false);
		toast.error("We couldn't open the step that confirms it's you.", {
			id: 'reauth-not-loaded',
			description: 'Nothing was changed. Check your connection, reload the page and try again.'
		});
	}
</script>

{#if prompt.current}
	<prompt.current />
{/if}
