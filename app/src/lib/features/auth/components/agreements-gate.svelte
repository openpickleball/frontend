<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { NEW_TAB } from '#lib/ui/legal.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { agreements } from '../agreements.svelte.js';
	import { asAppError, serverMessages } from '../forms.js';
	import SignOutButton from './sign-out-button.svelte';

	/**
	 * Shown in place of the page while the account must accept new agreement versions (backend
	 * ADR 0082). It lists only the agreements that changed. Sign out, the data copy and account
	 * deletion stay reachable, because the backend keeps them open while the account is held.
	 */
	let busy = $state(false);
	let problem = $state<string | null>(null);
	let loadFailed = $state(false);
	let title: HTMLElement | null = $state(null);

	async function read() {
		loadFailed = false;
		try {
			await agreements.load();
		} catch {
			loadFailed = true;
		}
	}

	onMount(() => {
		void read().then(() => title?.focus());
	});

	async function accept(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		problem = null;
		try {
			await agreements.accept();
			// Whatever the 403 blocked loads again.
			await invalidateAll();
		} catch (cause) {
			const error = asAppError(cause);
			const field = Object.values(serverMessages(error))[0];
			// A lost connection reads as the app's usual "We can't reach the server" text.
			problem = field ?? error.message;
		} finally {
			busy = false;
		}
	}

	const names = $derived((agreements.pending ?? []).map((item) => item.name));
</script>

<svelte:head>
	<title>New agreements · OPEN Pickleball</title>
</svelte:head>

<h1 bind:this={title} tabindex="-1" class="page-title outline-none">
	{agreements.pending?.length === 1
		? `Our ${names[0]} changed`
		: 'Our Terms and Privacy Policy changed'}
</h1>

{#if agreements.pending === null && !loadFailed}
	<p class="mt-4 flex items-center gap-2 text-secondary" role="status">
		<Spinner /> Checking what changed
	</p>
{:else if loadFailed}
	<div class="mt-8 grid gap-4">
		<Alert variant="destructive">
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>We could not check what changed.</AlertTitle>
			<AlertDescription>Check your connection and try again.</AlertDescription>
		</Alert>
		<Button onclick={() => void read()} class="justify-self-start">Try again</Button>
	</div>
{:else}
	<form method="post" onsubmit={accept} novalidate class="mt-4 grid gap-8">
		<p class="max-w-md text-secondary">
			To keep using OPEN, read the new
			{agreements.pending?.length === 1 ? 'version' : 'versions'} and accept.
		</p>
		<ul class="grid gap-2 border-y border-line py-4">
			{#each agreements.pending ?? [] as item (item.field)}
				<li>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- off-site openpb.org page -->
					<a
						href={item.href}
						target="_blank"
						rel="noopener"
						class="inline-flex min-h-10 items-center font-semibold underline underline-offset-4"
					>
						{item.name}<span class="sr-only">{NEW_TAB}</span>
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</li>
			{/each}
		</ul>
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
		<Button type="submit" aria-disabled={busy} aria-busy={busy} class="justify-self-start">
			{#if busy}<Spinner />{/if}
			Accept and continue
		</Button>
	</form>
{/if}

<Section title="If you do not accept" class="mt-12">
	<p class="max-w-md text-secondary">
		You can leave without accepting. You can still copy your data or delete your account.
	</p>
	<ul class="mt-4 grid gap-2">
		<li><SignOutButton /></li>
		<li>
			<a
				href={resolve(ROUTES.profileData)}
				class="inline-flex min-h-10 items-center underline underline-offset-4"
			>
				Copy of your data
			</a>
		</li>
		<li>
			<a
				href={resolve(ROUTES.settings)}
				class="inline-flex min-h-10 items-center underline underline-offset-4"
			>
				Delete your account
			</a>
		</li>
	</ul>
</Section>
