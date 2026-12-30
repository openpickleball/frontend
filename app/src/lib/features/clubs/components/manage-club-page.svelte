<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { TwoFactorNeeded, organizerTrail } from '#lib/features/organizer/index.js';
	import { CodeStrip } from '#lib/features/players/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import {
		ADMINS_SUMMARY,
		ADMINS_TITLE,
		CLUB,
		CLUB_CODE_USE,
		CLUB_LOADING,
		CLUB_TWO_FACTOR_TEXT,
		CLUB_TWO_FACTOR_TITLE,
		DETAILS_TITLE,
		EDIT,
		MANAGE_ADMINS,
		MANAGE_ORGANIZERS,
		NO_PLACE,
		ORGANIZERS_SUMMARY,
		ORGANIZERS_TITLE,
		placeOf
	} from '../copy.js';
	import ClubPicture from './club-picture.svelte';
	import ClubTakenDown from './club-taken-down.svelte';
	import EditClubDialog from './edit-club-dialog.svelte';

	/**
	 * A club's admin page, `/clubs/{code}/manage`: the profile with its edit, the picture, and the way
	 * to its organizers and admins. The route mounts a new one for another club or account. Display only: the
	 * backend decides who may change a club.
	 */
	let { code }: { code: string } = $props();

	const club = $derived(session.clubFor(code));
	// Everything below the details needs two-factor, so an account known to have none gets no way there.
	const needsTwoFactor = $derived(session.mfaEnrolled === false);

	let editOpen = $state(false);
	let editButton = $state<HTMLElement | null>(null);

	let twoFactorNotice = $state<HTMLElement | null>(null);
	let offered = false;

	// The app can learn that the account has no two-factor from a change that the backend refused. The
	// parts that need it then go, with their open dialogs. Focus that went with them goes to the notice,
	// and focus anywhere else stays.
	$effect.pre(() => {
		if (!needsTwoFactor) {
			offered = true;
			return;
		}
		if (!offered) return;
		offered = false;
		const had = document.activeElement;
		void tick().then(() => {
			if (had && !had.isConnected) twoFactorNotice?.focus();
		});
	});
</script>

<svelte:head>
	<title>{club?.name ?? CLUB} · OPEN Pickleball</title>
</svelte:head>

<Trail items={organizerTrail({ label: CLUB })} />

{#if club?.taken_down}<ClubTakenDown />{/if}

<div class="pt-4">
	<!-- Focus goes here when what had it is gone, as after a removal of the picture. -->
	<h1 tabindex="-1" class="page-title wrap-anywhere outline-none">{club?.name ?? CLUB}</h1>
</div>

{#if club === null}
	<LoadingState label={CLUB_LOADING} variant="page" />
{:else}
	{#if needsTwoFactor}
		<div bind:this={twoFactorNotice} tabindex="-1" class="mt-8 max-w-md outline-none">
			<TwoFactorNeeded title={CLUB_TWO_FACTOR_TITLE} text={CLUB_TWO_FACTOR_TEXT} />
		</div>
	{/if}

	<Section title={DETAILS_TITLE}>
		{#snippet aside()}
			{#if !needsTwoFactor}
				<Button variant="link" bind:ref={editButton} onclick={() => (editOpen = true)}>
					{EDIT}
				</Button>
			{/if}
		{/snippet}
		<div class="grid gap-4">
			<p class="wrap-anywhere">{placeOf(club) || NO_PLACE}</p>
			<div class="grid gap-1">
				<CodeStrip code={club.club} class="" testid="club-code" />
				<p class="max-w-md text-muted">{CLUB_CODE_USE}</p>
			</div>
		</div>
	</Section>

	{#if !needsTwoFactor}
		<ClubPicture {club} />

		<Section title={ORGANIZERS_TITLE}>
			{#snippet aside()}
				<SectionLink href={resolve(ROUTES.clubOrganizers, { code: club.club })}>
					{MANAGE_ORGANIZERS}
				</SectionLink>
			{/snippet}
			<p class="max-w-md text-muted">{ORGANIZERS_SUMMARY}</p>
		</Section>

		<Section title={ADMINS_TITLE}>
			{#snippet aside()}
				<SectionLink href={resolve(ROUTES.clubAdmins, { code: club.club })}>
					{MANAGE_ADMINS}
				</SectionLink>
			{/snippet}
			<p class="max-w-md text-muted">{ADMINS_SUMMARY}</p>
		</Section>
	{/if}

	<EditClubDialog bind:open={editOpen} {club} onclosed={() => editButton?.focus()} />
{/if}
