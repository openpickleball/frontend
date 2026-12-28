<script lang="ts">
	import { loadFailedText } from '#lib/api/index.js';
	import { tick, untrack, type Snippet } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES, citySchema, type CityInput, type PlayerCode } from '#lib/domain/index.js';
	import { DeleteAccountDialog, LocationField, session } from '#lib/features/auth/index.js';
	import type { PlaceSearch } from '#lib/features/places/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldLegend, FieldSet } from '#lib/ui/field/index.js';
	import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section, sectionClass } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import EmailChangeForm from './email-change-form.svelte';
	import EmailChangePending from './email-change-pending.svelte';
	import {
		CHANGE_EMAIL_ID,
		EmailChangeStore,
		type EmailChangeDeps
	} from './email-change.svelte.js';
	import { ESTIMATE_LINE, ESTIMATE_TITLE, REMOVE_ESTIMATE_ABOUT } from './estimate-copy.js';
	import { myCode } from './my-code.svelte.js';
	import { birthText, genderText, placeInput } from './profile-copy.js';
	import ProfilePictureSection from './profile-picture-section.svelte';
	import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
	import RemoveEstimateDialog from './remove-estimate-dialog.svelte';

	/**
	 * Profile > Profile details: every profile detail OPEN holds about the player, and where they
	 * play, which they can change. Each fixed detail says why it is fixed and how to fix a wrong
	 * one. An estimated rating can only be removed. The backend refuses any other change to these
	 * (ADR 0062): hiding the inputs is only a convenience. The page starts with the player's picture
	 * when they have one or may add one.
	 */
	let {
		deps = {},
		emailDeps = {},
		places
	}: {
		/** For tests. The page uses the real services. */
		deps?: Partial<ProfileDeps>;
		/** For tests: the email change's calls. */
		emailDeps?: Partial<EmailChangeDeps>;
		/** The city suggestions. Tests pass one with a stand-in search. */
		places?: PlaceSearch;
	} = $props();

	const store = untrack(() => new ProfileStore(deps));
	const emailChange = untrack(
		() =>
			new EmailChangeStore({
				// A 401 that is not a request to reauthenticate: the session the call was sent from has
				// ended. While it is still the one here, mark this device signed out and run the guard
				// again, which sends the player to sign in. A late answer for another changes nothing.
				onEnded: (sent) => {
					if (!session.isCurrent(sent)) return;
					if (session.isSignedIn) session.expire(sent);
					void invalidateAll();
				},
				...emailDeps
			})
	);
	let pendingView = $state<ReturnType<typeof EmailChangePending> | null>(null);

	// Load once the gate has the player's code, and again only for a different code, as the
	// Privacy page does.
	const ready = $derived(myCode.status === 'ready' ? myCode.code : null);
	let loadedFor = $state<PlayerCode | null>(null);
	$effect(() => {
		const code = ready;
		if (code === null) return;
		untrack(() => {
			if (code === loadedFor) return;
			loadedFor = code;
			void store.load();
			void emailChange.load();
		});
	});

	// Shown for the code the details belong to, and kept while the gate checks that code again.
	const shown = $derived(
		loadedFor !== null &&
			myCode.code === loadedFor &&
			(myCode.status === 'ready' || myCode.status === 'loading')
	);

	const REMOVE_ESTIMATE_ID = 'profile-remove-estimate';
	let removingEstimate = $state(false);

	const CITY_ID = 'profile-city';
	let place = $state<CityInput>({ text: '', chosen: null });
	/** Typed text with no picked city. Checked here, before anything is sent. */
	let refusal = $state('');

	// The field shows what the backend holds after each read, and after each place save (in
	// `submit`). A picture change also changes the profile, but leaves typed text alone.
	$effect(() => {
		if (store.status !== 'ready') return;
		untrack(() => {
			if (store.profile) place = placeInput(store.profile);
		});
	});

	const fieldError = $derived(
		refusal || [store.errors.city, store.errors.region].filter(Boolean).join(' ')
	);

	/** A new value: the last refusal was about the old one. */
	function changed() {
		refusal = '';
		store.clearErrors();
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (store.saving) return;
		const parsed = citySchema.safeParse(place);
		if (!parsed.success) {
			refusal = parsed.error.issues[0]?.message ?? '';
			return;
		}
		refusal = '';
		// The field is locked while saving, which takes focus from it. A player who saved from the
		// field (Enter) gets it back, with any message for it.
		const field = document.getElementById(CITY_ID);
		const fromField = document.activeElement === field;
		// An empty city or region is sent as null, which the backend stores as empty.
		const savedFor = loadedFor;
		const saved = await store.savePlace({
			city: parsed.data.city || null,
			region: parsed.data.region || null
		});
		if (saved && store.profile) place = placeInput(store.profile);
		if (fromField) {
			await tick();
			// Only if focus has not gone somewhere else meanwhile.
			const now = document.activeElement;
			if (!now || now === document.body) field?.focus();
		}
		if (saved && savedFor && store.profile) {
			// Rankings offers the player's own region and city from `myCode`, so it shows the new ones.
			myCode.showPlace(savedFor, store.profile.city, store.profile.region);
		}
		if (saved) toast('Saved');
	}
</script>

<!-- A fixed detail: its title, its value, and why it can't be changed here. -->
{#snippet detail(title: string, value: string, line: Snippet, testid?: string)}
	<li data-testid={testid}>
		<Item>
			<ItemContent>
				<ItemTitle>{title}</ItemTitle>
				<span class="text-base wrap-anywhere">{value}</span>
				<ItemDescription>{@render line()}</ItemDescription>
			</ItemContent>
		</Item>
	</li>
{/snippet}

<!-- "delete your account" opens the delete dialog, the way to fix a set-once detail. -->
{#snippet deleteLink()}
	<DeleteAccountDialog>
		{#snippet trigger({ props })}
			<Button {...props} variant="link" size="inline" class="text-sm">delete your account</Button>
		{/snippet}
	</DeleteAccountDialog>
{/snippet}

<!-- The privacy page, where the player chooses how the last name shows. -->
{#snippet visibilityLink()}
	<Button variant="link" size="inline" class="text-sm" href={resolve(ROUTES.profilePrivacy)}>
		Profile visibility
	</Button>
{/snippet}

<!--
	Locked (13 to 17): the initial stays on until 18. Nothing changes it then: the player can.
	Unlocked: the player chooses, whichever way it shows now.
-->
{#snippet nameLine()}
	{#if store.profile?.nameLocked}
		From your sign-up. Your last name stays as an initial until you turn 18. Then you can change it
		in {@render visibilityLink()}.
	{:else}
		From your sign-up. You choose how your last name shows in {@render visibilityLink()}.
	{/if}
{/snippet}

<!-- Offered while nothing is pending and the form is closed: a pending change has its own buttons. -->
{#snippet emailLine()}
	{#if session.passwordless}
		We send emails about your account to this address.
	{:else}
		You sign in with this address.
	{/if}
	{#if emailChange.loaded && !emailChange.pending && !emailChange.open}
		<Button
			id={CHANGE_EMAIL_ID}
			variant="link"
			size="inline"
			class="text-sm"
			onclick={() => emailChange.show()}
		>
			Change email
		</Button>
	{/if}
{/snippet}

{#snippet setOnceLine()}
	Set once at sign-up. If it's wrong, {@render deleteLink()} and sign up again.
{/snippet}

<!--
	The backend takes the estimate once, at sign-up or when the player is created. After that the
	player can only remove it.
-->
{#snippet estimateLine()}
	{ESTIMATE_LINE}
	<Button
		id={REMOVE_ESTIMATE_ID}
		variant="link"
		size="inline"
		class="text-sm"
		onclick={() => (removingEstimate = true)}
	>
		Remove<span class="sr-only">{` ${REMOVE_ESTIMATE_ABOUT}`}</span>
	</Button>
{/snippet}

{#if shown}
	<!-- flow-root keeps the first section's margin inside, so the block stays put when the details
		replace the spinner (frontend#866). -->
	<div class="flow-root" data-testid="profile-details">
		{#if store.status === 'ready' && store.profile}
			{const profile = $derived(store.profile)}
			<ProfilePictureSection {store} />

			<Section title="Your details">
				<ItemGroup>
					{@render detail('Name', profile.displayName, nameLine, 'profile-name')}
					{@render detail('Email', session.email ?? '', emailLine)}
					{@render detail(
						'Birth month and year',
						birthText(profile.birthMonth, profile.birthYear),
						setOnceLine
					)}
					{@render detail('Gender', genderText(profile.genderDivision), setOnceLine)}
					{#if profile.estimatedRating}
						{@render detail(
							ESTIMATE_TITLE,
							profile.estimatedRating,
							estimateLine,
							'profile-estimate'
						)}
					{/if}
				</ItemGroup>
				<RemoveEstimateDialog {store} bind:open={removingEstimate} openerId={REMOVE_ESTIMATE_ID} />
				<EmailChangePending bind:this={pendingView} store={emailChange} />
			</Section>

			<EmailChangeForm store={emailChange} onsent={() => pendingView?.focusStatus()} />

			<form method="post" onsubmit={submit} novalidate aria-busy={store.saving}>
				<!-- The section line runs the full column, as every section's does. Only the field is limited. -->
				<FieldSet class={cn(sectionClass, 'gap-4')}>
					<FieldLegend>Where you play</FieldLegend>
					<div class="grid max-w-md gap-4">
						<p class="text-base text-muted">
							Other players see it only if you allow it in Profile visibility.
						</p>
						<LocationField
							id={CITY_ID}
							label="City"
							bind:value={place}
							error={fieldError}
							locked={store.saving}
							{places}
							onchange={changed}
						/>
					</div>
				</FieldSet>

				<div class="mt-8 grid max-w-md gap-4">
					<div>
						<Button type="submit" aria-disabled={store.saving}>
							{#if store.saving}<Spinner />{/if}
							{store.saving ? 'Saving…' : 'Save'}
						</Button>
					</div>
					<!-- Below the button, so a message doesn't push the form down and move the button. -->
					{#if store.formError}
						<Alert variant="destructive">
							<CircleAlertIcon aria-hidden="true" />
							<AlertTitle>{store.formError}</AlertTitle>
						</Alert>
					{/if}
				</div>
			</form>
		{:else if store.status === 'unavailable'}
			<p class="mt-8 max-w-md text-base text-muted">You can't see your details in the app yet.</p>
		{:else if store.status === 'error'}
			<div class="mt-8">
				<p class="max-w-md text-base text-muted">
					{loadFailedText(store.errorKind, 'your details')}
				</p>
				<Button variant="outline" size="sm" class="mt-4" onclick={() => store.load()}>
					Try again
				</Button>
			</div>
		{:else}
			<LoadingState label="Loading your details…" variant="page" />
		{/if}
	</div>
{/if}
