<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { asAppError } from '../forms.js';
	import { offeredProviders } from '../provider-sign-in.js';
	import { createRoundTrip } from '../round-trip.svelte.js';
	import type { Provider } from '../session.svelte.js';

	/**
	 * A button for each provider the player can sign in with, or nothing. They come after a read, so
	 * they sit below the form's own button, where they don't move a field while the player types. They
	 * both sign in and sign up: the backend knows whether the account exists. Google's has the logo and
	 * the colors its branding rules ask for.
	 */
	let {
		next,
		busy = $bindable(false),
		blocked = false
	}: {
		/** Where the player was going, as the page's address has it. */
		next: string | null;
		/** The player is leaving for a provider: the form holds its other ways. */
		busy?: boolean;
		/** Another way to sign in is out: pressing does nothing. */
		blocked?: boolean;
	} = $props();

	let providers = $state<Provider[]>([]);
	let problem = $state('');
	const trip = createRoundTrip('login', () => next);

	$effect(() => {
		busy = trip.busy !== null;
	});

	onMount(async () => {
		try {
			providers = await offeredProviders();
		} catch {
			// The form above still works, and says itself when there is no connection.
		}
	});

	async function start(provider: string) {
		if (blocked) return;
		problem = '';
		try {
			await trip.start(provider);
		} catch (cause) {
			problem = asAppError(cause).message;
		}
	}
</script>

{#if providers.length > 0}
	<!-- A container, so the buttons get less side padding with large text: the logo needs the room. -->
	<div class="@container grid gap-4">
		<p class="flex items-center gap-4 text-sm text-muted">
			<span aria-hidden="true" class="h-px flex-1 bg-line"></span>
			or
			<span aria-hidden="true" class="h-px flex-1 bg-line"></span>
		</p>
		{#each providers as { id, name } (id)}
			{const google = $derived(id === 'google')}
			<Button
				type="button"
				variant="outline"
				class={[
					'w-full whitespace-normal',
					google && 'border-google-edge bg-google text-google-text hover:border-google-text'
				]}
				aria-disabled={trip.busy !== null || blocked}
				aria-busy={trip.busy === id}
				onclick={() => start(id)}
			>
				{#if trip.busy === id}
					<Spinner />
				{:else if google}
					<!-- Google's own file, never stretched or recolored: its branding rules ask for that. -->
					<img
						src={asset('img/google-g.png')}
						alt=""
						width="20"
						height="20"
						class="size-5 shrink-0"
					/>
				{/if}
				{trip.busy === id ? `Opening ${name}…` : `Continue with ${name}`}
			</Button>
		{/each}
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
	</div>
{/if}
