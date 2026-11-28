<script lang="ts">
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { toAppError } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Card,
		CardContent,
		CardDescription,
		CardFooter,
		CardHeader,
		CardTitle
	} from '#lib/ui/card/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { DATA_EXPORT_FILENAME, downloadDataExport, saveDataExport } from './data-export.js';

	/**
	 * The page the data export email links to. The key works once, so nothing is sent until the
	 * player presses Download: a reload, a prefetch or a link preview can't use it up.
	 */
	let {
		key,
		deps = {}
	}: {
		/** The key from the link in the email. */
		key: string;
		/** For tests. The page uses the real services. */
		deps?: Partial<{
			downloadDataExport: (key: string) => Promise<string>;
			saveDataExport: (text: string) => void;
		}>;
	} = $props();

	/** The browser refused to save the file. The download is kept, so trying again only saves. */
	const SAVE_FAILED = "We couldn't save the file. Try again.";

	let phase = $state<'ready' | 'saved' | 'used'>('ready');
	let busy = $state(false);
	let problem = $state<string | null>(null);
	let heading = $state<HTMLElement | null>(null);
	/**
	 * The file once the backend sent it. The key is spent from then on, so every later save uses
	 * this text and never calls the backend again.
	 */
	let file = $state<string | null>(null);

	async function download() {
		if (busy) return;
		busy = true;
		problem = null;
		try {
			file ??= await (deps.downloadDataExport ?? downloadDataExport)(key);
			save(file);
		} catch (cause) {
			const error = toAppError(cause);
			// Used, expired, unknown or another account's key: the backend says 404 to all of them.
			if (error.status === 404) phase = 'used';
			else problem = error.message;
		} finally {
			busy = false;
		}
		// The button is gone after a result: move focus to the heading that says what happened.
		if (phase !== 'ready') queueMicrotask(() => heading?.focus());
	}

	/** Save the kept file on the device. A refusal is shown, and the file stays kept. */
	function save(text: string) {
		problem = null;
		try {
			(deps.saveDataExport ?? saveDataExport)(text);
			phase = 'saved';
		} catch {
			problem = SAVE_FAILED;
		}
	}

	// The title follows the heading, so the tab and the history entry name the view.
	const title = $derived(
		{
			ready: 'Download your data',
			saved: 'Your data is saved',
			used: "This link doesn't work anymore"
		}[phase]
	);
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

<Card aria-labelledby="export-title">
	<CardHeader>
		<CardTitle level="h1" id="export-title" bind:ref={heading} tabindex={-1} class="outline-none">
			{title}
		</CardTitle>
		{#if phase === 'ready'}
			<CardDescription>
				Save a copy of the data OPEN holds about you, as one file. This link works once.
			</CardDescription>
		{:else if phase === 'saved'}
			<CardDescription>
				It's saved as {DATA_EXPORT_FILENAME}. If the file didn't appear, press Save again. This link
				doesn't work anymore. To get a new copy, ask again on Copy of your data.
			</CardDescription>
		{:else}
			<CardDescription>
				It may have expired or been used already. Make sure you're signed in with the account that
				asked for it. You can ask for a new one on Copy of your data.
			</CardDescription>
		{/if}
	</CardHeader>
	{#if problem}
		<CardContent>
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		</CardContent>
	{/if}
	<CardFooter>
		{#if phase === 'ready'}
			<Button class="w-full" aria-disabled={busy} aria-busy={busy} onclick={download}>
				{#if busy}<Spinner />{/if}
				Download your data
			</Button>
		{:else}
			{#if phase === 'saved' && file !== null}
				<!-- Saves the kept file again: the key is spent, so this never calls the backend. -->
				<Button variant="outline" class="w-full" onclick={() => file !== null && save(file)}>
					Save again
				</Button>
			{/if}
			<Button href={resolve(ROUTES.profileData)} class="w-full">Copy of your data</Button>
		{/if}
	</CardFooter>
</Card>
