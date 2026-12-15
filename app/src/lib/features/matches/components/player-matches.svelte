<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { resolve } from '$app/paths';
	import { ROUTES, parsePlayerCode, type Match } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import { DemonstrationBadge } from '#lib/ui/demonstration-badge/index.js';
	import { matchCountLabel, showsDemonstration } from '../format.js';
	import type { PlayerMatchFeed } from '../player-feed.svelte.js';
	import LoadError from './load-error.svelte';
	import MatchList from './match-list.svelte';
	import PlayerMatchRow, { feedRowId } from './player-match-row.svelte';

	/**
	 * A player's matches on their profile, below the ratings. The profile page loads the first
	 * page and waits for it, so this shows what came back: the rows, "No matches yet.", or an
	 * error with Try again. A 404 (an unknown code or an inactive account, which the backend
	 * answers alike) leaves the section out and never says why.
	 */
	let {
		feed,
		player,
		name,
		cap,
		allHref,
		linkRows = false
	}: {
		/**
		 * Show only this many rows, as "Recent matches", with no Show more. `allHref` is then the way
		 * to the rest, in the section's aside.
		 */
		cap?: number;
		allHref?: string;
		/** Each row opens its match page. For the signed-in player's own profile only. */
		linkRows?: boolean;
		/** The parent owns it and loads the first page. */
		feed: PlayerMatchFeed;
		/** The profile player's code, as the backend sent it. The rows read the matches from it. */
		player: string;
		/** The profile player's display name, for the list's label. */
		name: string;
	} = $props();

	const you = $derived.by(() => {
		const parsed = parsePlayerCode(player);
		return parsed.ok ? parsed.value : null;
	});

	let section = $state<HTMLElement | null>(null);

	// Try again is gone while the page loads again, so put focus on the section once it settles. A
	// 404 this time leaves the section out, so focus goes to the page's title instead of the body.
	// A retry that was dropped (the player left the page) moves no focus.
	async function retry() {
		if (!(await feed.retry())) return;
		await tick();
		(section ?? document.querySelector<HTMLElement>('h1[tabindex]'))?.focus();
	}

	// Focus moves to the first new row, so a keyboard or screen reader player reads on from there.
	async function more() {
		const first = await feed.more();
		if (first === null) {
			// The list got shorter between two reads and the button is gone: keep focus in the section.
			if (!feed.hasMore && feed.moreStatus === 'idle' && feed.status === 'ready') {
				await tick();
				section?.focus();
			}
			return;
		}
		await tick();
		document.getElementById(feedRowId(feed.items[first].code))?.focus();
	}

	// The rows show a change only on the player's own list (`linkRows`), so only it needs the label.
	const shown = $derived(cap ? feed.items.slice(0, cap) : feed.items);
	const demonstration = $derived(linkRows && feed.status === 'ready' && showsDemonstration(shown));

	const busy = $derived(feed.moreStatus === 'loading');
</script>

{#snippet row(match: Match)}
	<PlayerMatchRow
		{match}
		player={you}
		href={linkRows ? resolve('/matches/[code]', { code: match.code }) : undefined}
		ratingChange={linkRows}
	/>
{/snippet}

{#snippet count()}
	{#if feed.status === 'ready' && feed.count > 0}
		<span class="text-base text-muted" data-testid="feed-count">{matchCountLabel(feed.count)}</span>
	{/if}
{/snippet}

{#snippet demoTag()}
	<DemonstrationBadge />
{/snippet}

{#snippet allMatches()}
	<SectionLink href={allHref ?? ''}>All matches</SectionLink>
{/snippet}

{#if feed.status !== 'hidden' && feed.status !== 'idle'}
	<Section
		title={cap ? 'Recent matches' : 'Matches'}
		aside={cap && allHref
			? feed.status === 'ready' && feed.count > 0
				? allMatches
				: undefined
			: count}
		tag={demonstration ? demoTag : undefined}
		tagBelow
		bind:ref={section}
		tabindex={-1}
		class="outline-none"
		data-testid="player-matches"
	>
		{#if feed.status === 'error'}
			<LoadError kind={feed.errorKind} onretry={retry} own={false} />
		{:else if feed.status === 'loading'}
			<LoadingState label="Loading matches…" variant="list" />
		{:else if feed.count === 0 || feed.items.length === 0}
			<p class="max-w-md text-muted">No matches yet.</p>
		{:else}
			<MatchList matches={shown} {row} label="Matches of {name}" underTitle />
			{#if !cap && (feed.hasMore || feed.moreStatus === 'error')}
				<div class="mt-4 grid gap-8">
					{#if feed.moreStatus === 'error'}
						<Alert variant={feed.moreErrorKind === 'network' ? 'default' : 'destructive'}>
							{#if feed.moreErrorKind === 'network'}
								<WifiOffIcon aria-hidden="true" />
								<AlertTitle>You're offline.</AlertTitle>
								<AlertDescription>
									More matches need a connection. Check it, then choose Show more again.
								</AlertDescription>
							{:else if feed.moreErrorKind === 'unauthenticated'}
								<CircleAlertIcon aria-hidden="true" />
								<AlertTitle>You're not signed in.</AlertTitle>
								<AlertDescription>
									<Button variant="link" size="inline" href={resolve(ROUTES.login)}>Sign in</Button> to
									see more matches.
								</AlertDescription>
							{:else if feed.moreErrorKind === 'not_found'}
								<!-- The backend answers an account gone inactive and an unknown code alike: never say which. -->
								<CircleAlertIcon aria-hidden="true" />
								<AlertTitle>More matches didn't load.</AlertTitle>
								<AlertDescription>
									These matches can't be shown now. Reload the page to see what can.
								</AlertDescription>
							{:else}
								<CircleAlertIcon aria-hidden="true" />
								<AlertTitle>More matches didn't load.</AlertTitle>
								<AlertDescription>
									{feed.moreErrorKind === 'throttled'
										? 'Too many requests in a short time. Wait a minute, then choose Show more again.'
										: 'Something went wrong on our side. Wait a moment, then choose Show more again.'}
								</AlertDescription>
							{/if}
						</Alert>
					{/if}
					<div class="flex flex-wrap items-center justify-between gap-3">
						<span class="text-base text-muted" data-testid="feed-shown">
							Showing {feed.items.length} of {feed.count}
						</span>
						<Button
							variant="outline"
							size="sm"
							aria-disabled={busy}
							aria-busy={busy}
							onclick={() => {
								if (!busy) void more();
							}}
						>
							Show more
						</Button>
					</div>
				</div>
			{/if}
		{/if}
	</Section>
{/if}
