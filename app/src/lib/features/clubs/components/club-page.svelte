<script lang="ts">
	import { tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { resolve } from '$app/paths';
	import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { failedOnHold, session } from '#lib/features/auth/index.js';
	import { ProfileHeader } from '#lib/features/players/index.js';
	import { Alert, AlertAction, AlertTitle } from '#lib/ui/alert/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NotFound } from '#lib/ui/not-found/index.js';
	import { ClubView, type ClubViewDeps } from '../club-view.svelte.js';
	import {
		CLUB,
		CLUB_LOADING,
		CLUB_UNVERIFIED,
		MANAGE_CLUB,
		TRY_AGAIN,
		clubLoadFailed,
		placeOf
	} from '../copy.js';
	import ClubTakenDown from './club-taken-down.svelte';
	import ReportClub from './report-club.svelte';
	import ShareClub from './share-club.svelte';

	/**
	 * A club's page, `/clubs/{code}`, for any signed-in player. The route mounts a new one for another
	 * club or account. Display only: the backend decides who gets the club and who manages it.
	 */
	let {
		code,
		homeLink = true,
		deps
	}: {
		/** As typed in the address. The backend decides what it accepts. */
		code: string;
		/** "Back to home" on the not found page. Off where the layout shows one (Simple view). */
		homeLink?: boolean;
		/** The reads. The real ones, unless a test gives its own. */
		deps?: ClubViewDeps;
	} = $props();

	const view = untrack(() => new ClubView(deps));
	$effect(() => {
		const current = code;
		untrack(() => void view.load(current));
		return () => view.cancel();
	});

	const admin = $derived(view.club !== null && session.isAdminOfClub(view.club.club));

	const TITLE_ID = 'club-title';
	/** Try again goes while the page loads, so focus moves to the title, whichever one shows then. */
	async function retry() {
		if (!(await view.retry())) return;
		await tick();
		document.getElementById(TITLE_ID)?.focus();
	}
</script>

<svelte:head>
	{#if view.status !== 'not-found'}
		<title>{view.club?.name ?? CLUB} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#snippet manage(club: string)}
	{#if admin}
		<Button variant="outline" href={resolve(ROUTES.clubManage, { code: club })}>
			{MANAGE_CLUB}
		</Button>
	{/if}
{/snippet}

{#if view.status === 'not-found'}
	<NotFound headingId={TITLE_ID} {homeLink} />
{:else}
	<Trail
		items={[
			{ label: 'Home', href: resolve(ROUTES.home) },
			view.club
				? { label: view.club.name }
				: view.status === 'loading'
					? { label: '', loading: true }
					: { label: CLUB }
		]}
	/>
	{#if view.club}
		{const club = $derived(view.club)}
		{#if club.taken_down}<ClubTakenDown />{/if}
		<ProfileHeader name={club.name} titleId={TITLE_ID} place={placeOf(club)} />
		<p class="mt-4 max-w-md text-muted">{CLUB_UNVERIFIED}</p>
		<div class="@container mt-4">
			{#if club.taken_down}
				{@render manage(club.club)}
			{:else}
				<ShareClub code={club.club}>{@render manage(club.club)}</ShareClub>
			{/if}
		</div>
		{#if !admin && !club.taken_down && !view.noPlayer}
			<ReportClub {club} />
		{/if}
	{:else}
		<div class="pt-4">
			<h1 id={TITLE_ID} tabindex="-1" class="page-title outline-none">{CLUB}</h1>
		</div>
		{#if view.error}
			<Alert variant="destructive" class="mt-8">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{failedOnHold(null, view.error.code)
						? AGREEMENTS_REQUIRED_MESSAGE
						: clubLoadFailed(view.error.kind)}
				</AlertTitle>
				<AlertAction>
					<Button variant="outline" size="sm" onclick={() => void retry()}>{TRY_AGAIN}</Button>
				</AlertAction>
			</Alert>
		{:else}
			<LoadingState label={CLUB_LOADING} variant="page" />
		{/if}
	{/if}
{/if}
