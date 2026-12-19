<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
	import { loadAccountState } from '#lib/features/auth/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { TRY_AGAIN } from '../copy.js';

	/**
	 * In place of one of the account's two lists, its organizers or its clubs, that could not be read.
	 * It never says that the list is empty. Try again reads both.
	 */
	let {
		message,
		held,
		onretried
	}: {
		/** What could not be read. */
		message: string;
		/** The updated terms keep the list from being read. */
		held: boolean;
		/** It was read, and this is gone: put focus on what took its place. */
		onretried: () => void;
	} = $props();

	let root = $state<HTMLDivElement | null>(null);
	let reading = $state(false);

	async function again() {
		if (reading) return;
		reading = true;
		await loadAccountState();
		reading = false;
		await tick();
		if (!root) onretried();
	}
</script>

<div bind:this={root} class="grid max-w-md justify-items-start gap-4">
	<Alert variant="destructive">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{held ? AGREEMENTS_REQUIRED_MESSAGE : message}</AlertTitle>
	</Alert>
	<Button
		variant="outline"
		size="sm"
		aria-disabled={reading}
		aria-busy={reading}
		onclick={() => void again()}
	>
		{#if reading}<Spinner />{/if}
		{TRY_AGAIN}
	</Button>
</div>
