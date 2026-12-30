<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { onDestroy, tick, untrack } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { snapshot } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating } from '$app/state';
	import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { failedOnHold, watchSameAccount } from '#lib/features/auth/index.js';
	import { keepScroll } from '#lib/features/matches/index.js';
	import {
		FormatPick,
		ProfileHeader,
		keepList,
		listStamp,
		newListKey,
		recallList
	} from '#lib/features/players/index.js';
	import type { listClubRankings } from '#lib/features/rankings/index.js';
	import { Alert, AlertAction, AlertTitle } from '#lib/ui/alert/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { NotFound } from '#lib/ui/not-found/index.js';
	import { ClubMatches, type KeptMatches } from '../club-matches.svelte.js';
	import { ClubMembers, type KeptMembers } from '../club-members.svelte.js';
	import { ClubRankings, type KeptRankings } from '../club-rankings.svelte.js';
	import { ClubView, type ClubViewDeps } from '../club-view.svelte.js';
	import {
		CLUB,
		CLUB_LOADING,
		CLUB_UNVERIFIED,
		MANAGE_CLUB,
		TRY_AGAIN,
		clubLoadFailed,
		memberCountText,
		placeOf
	} from '../copy.js';
	import { Membership } from '../membership.svelte.js';
	import type { clubMatches, clubMembers } from '../services.js';
	import ClubMatchesSection from './club-matches.svelte';
	import ClubMembersSection from './club-members.svelte';
	import ClubMembership from './club-membership.svelte';
	import ClubRankingsSection from './club-rankings.svelte';
	import ClubTakenDown from './club-taken-down.svelte';
	import ReportClub from './report-club.svelte';
	import ShareClub from './share-club.svelte';

	/**
	 * A club's page, `/clubs/{code}`, for any signed-in player. The route mounts a new one for another
	 * club or account. Display only: the backend decides who gets the club and who manages it.
	 */
	let {
		code,
		pick = new FormatPick(),
		homeLink = true,
		deps,
		members,
		rankings,
		matches
	}: {
		/** As typed in the address. The backend decides what it accepts. */
		code: string;
		/** Singles or Doubles for the rankings, which the route keeps in the address. */
		pick?: FormatPick;
		/** "Back to home" on the not found page. Off where the layout shows one (Simple view). */
		homeLink?: boolean;
		/** The reads. The real ones, unless a test gives its own. */
		deps?: Partial<ClubViewDeps>;
		/** The read of the members. The real one, unless a test gives its own. */
		members?: typeof clubMembers;
		/** The read of the rankings. The real one, unless a test gives its own. */
		rankings?: typeof listClubRankings;
		/** The read of the matches. The real one, unless a test gives its own. */
		matches?: typeof clubMatches;
	} = $props();

	const view = untrack(() => new ClubView(deps));
	// A pick for the rankings replaces the address, and then `code` is sent again with the same text. An
	// effect that reads the prop runs again for that. A derived value only tells about another club.
	const wanted = $derived(code);
	$effect(() => {
		const current = wanted;
		untrack(() => void view.load(current));
		return () => view.cancel();
	});

	const TITLE_ID = 'club-title';
	const focusTitle = async () => {
		await tick();
		document.getElementById(TITLE_ID)?.focus();
	};

	// The rankings, the members and the matches load beside the club. The page is for one club, so they are too.
	const ranked = untrack(() => new ClubRankings(code, rankings));
	const list = untrack(() => new ClubMembers(code, members));
	const played = untrack(() => new ClubMatches(code, matches));
	onDestroy(() => {
		ranked.cancel();
		list.cancel();
		played.cancel();
	});
	// Back and Forward show the lists as the player left them, with no read. The history entry keeps
	// only a key (`kept-lists.ts`), and a list with nothing under it loads as on a new visit.
	type KeptLists = {
		members: KeptMembers | null;
		rankings: KeptRankings | null;
		matches: KeptMatches | null;
	};
	let key = newListKey();
	let left: KeptLists | null = null;
	/** Whom the lists on the page were read for. */
	let readFor: string | null = null;
	/** The lists have had their first read, or came back from the history entry. */
	let opened = $state(false);
	snapshot<string | null>({
		id: 'club-members',
		capture: () => {
			const now: KeptLists = {
				members: list.kept,
				rankings: ranked.kept,
				matches: played.kept
			};
			if (Object.values(now).every((kept) => kept === null)) return null;
			if (readFor === null || readFor !== listStamp()) return null;
			keepList(key, readFor, now);
			return key;
		},
		restore: (value) => {
			key = value ?? newListKey();
			left = recallList<KeptLists>(key, listStamp());
		},
		reset: () => {
			key = newListKey();
			left = null;
		}
	});
	// SvelteKit restores at the end of a Back or Forward, so wait for it before the read.
	$effect(() => {
		if (navigating.type === 'popstate' || opened) return;
		opened = true;
		untrack(() => {
			readFor = listStamp();
			if (left?.rankings) ranked.restore(left.rankings);
			if (left?.members) list.restore(left.members);
			else void list.load();
			if (left?.matches) played.restore(left.matches);
			else void played.load();
			left = null;
		});
	});
	// Once the effect above has opened the page, so a format that was kept is not read. From then on only
	// a pick asks for a ranking: a navigation must not read one that failed again (frontend#993).
	$effect(() => {
		const format = pick.group;
		if (opened) untrack(() => void ranked.show(format));
	});
	keepScroll(
		'club',
		() =>
			view.status === 'ready' &&
			list.status !== 'loading' &&
			played.status !== 'loading' &&
			(ranked.feed.status === 'ready' || ranked.feed.status === 'error')
	);

	const membership = new Membership(view, watchSameAccount(), {
		changed: () => {
			readFor = listStamp();
			void list.reload();
			ranked.changed();
			// Not the matches: who is a member has no part in that list, so its rows are still right. A
			// setting can have changed them, which `readFor` no longer tells, so `ClubMatches.kept` does.
		},
		// Its dialog has to be gone first, or a screen reader doesn't hear the toast.
		gone: async (said) => {
			await focusTitle();
			if (said) toast(said);
		}
	});

	/** Try again goes while the page loads, so focus moves to the title, whichever one shows then. */
	async function retry() {
		if (await view.retry()) await focusTitle();
	}
</script>

<svelte:head>
	{#if view.status !== 'not-found'}
		<title>{view.club?.name ?? CLUB} · OPEN Pickleball</title>
	{/if}
</svelte:head>

{#snippet manage(club: string)}
	{#if view.admin}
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
		<ProfileHeader
			name={club.name}
			titleId={TITLE_ID}
			place={placeOf(club)}
			detail={view.memberCount === null ? '' : memberCountText(view.memberCount)}
			picture={club.picture}
		/>
		<p class="mt-4 max-w-md text-muted">{CLUB_UNVERIFIED}</p>
		<div class="@container mt-4">
			<ClubMembership {view} {membership} titleId={TITLE_ID}>
				{#snippet row(buttons)}
					{#if club.taken_down}
						<div class="flex flex-wrap gap-3">
							{@render buttons()}
							{@render manage(club.club)}
						</div>
					{:else}
						<ShareClub code={club.club} before={buttons}>{@render manage(club.club)}</ShareClub>
					{/if}
				{/snippet}
			</ClubMembership>
		</div>
		<ClubRankingsSection rankings={ranked} {pick} ownCode={view.ownCode} />
		<ClubMembersSection {list} ownCode={view.ownCode} />
		<ClubMatchesSection list={played} />
		<!-- Not while it isn't known who the admins are: they get no report. -->
		{#if view.admin === false && !club.taken_down && !view.noPlayer}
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
