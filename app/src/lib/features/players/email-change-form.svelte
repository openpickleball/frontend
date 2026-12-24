<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { session } from '#lib/features/auth/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldLegend, FieldSet, TextField } from '#lib/ui/field/index.js';
	import { sectionClass } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { CHANGE_EMAIL_ID, type EmailChangeStore } from './email-change.svelte.js';

	/** The Change email form, opened from Profile details. */
	let {
		store,
		onsent
	}: {
		store: EmailChangeStore;
		/** The backend sent the link. */
		onsent?: () => void;
	} = $props();

	const FIELD_ID = 'change-email-new';
	/** A player with no password signs in with a connected account, not with the address. */
	const whatHappens = $derived(
		session.passwordless
			? 'Your account keeps its current address until you open it. When you do, we email your current address to say it changed, and your other devices stay signed in.'
			: 'You keep signing in with your current address until you open it. When you do, we email your current address to say your login changed, and your other devices stay signed in.'
	);
	let address = $state('');

	// Open: start with an empty field, and put the cursor in it.
	$effect(() => {
		if (!store.open) return;
		address = '';
		void tick().then(() => document.getElementById(FIELD_ID)?.focus());
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const field = document.getElementById(FIELD_ID);
		const fromField = document.activeElement === field;
		const sent = await store.send(address);
		if (sent) {
			onsent?.();
			return;
		}
		// The field is locked while sending, which takes focus from it.
		await tick();
		if (fromField || store.fieldError) document.getElementById(FIELD_ID)?.focus();
	}

	async function close() {
		store.hide();
		await tick();
		document.getElementById(CHANGE_EMAIL_ID)?.focus();
	}
</script>

{#if store.open}
	<form method="post" onsubmit={submit} novalidate aria-busy={store.busy === 'send'}>
		<FieldSet class={cn(sectionClass, 'gap-4')}>
			<FieldLegend>Change email</FieldLegend>
			<div class="grid max-w-md gap-4">
				<p class="text-base text-muted">
					We'll send a link to the new address. {whatHappens} We may ask you to confirm it's you first.
				</p>
				<TextField
					id={FIELD_ID}
					name="email"
					label="New email"
					type="email"
					autocomplete="email"
					inputmode="email"
					bind:value={address}
					error={store.fieldError}
					readonly={store.busy === 'send'}
					oninput={() => store.clearMessages()}
				/>
			</div>
		</FieldSet>
		<div class="mt-8 grid max-w-md gap-4">
			<div class="flex flex-wrap gap-3">
				<Button type="submit" aria-disabled={store.busy === 'send'}>
					{#if store.busy === 'send'}<Spinner />{/if}
					{store.busy === 'send' ? 'Sending…' : 'Send link'}
				</Button>
				<Button type="button" variant="outline" onclick={close}>Cancel</Button>
			</div>
			<!-- Below the buttons, so a message doesn't push the form down and move them. -->
			{#if store.problem}
				<Alert variant="destructive">
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{store.problem}</AlertTitle>
				</Alert>
			{/if}
		</div>
	</form>
{/if}
