<script lang="ts" module>
	import type { MatchCode } from '#lib/domain/index.js';

	/** The row's id, so the feed can move focus to the first row Show more added. */
	export function feedRowId(code: MatchCode): string {
		return `feed-${code}`;
	}
</script>

<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		ROUTES,
		otherSide,
		pointsDifference,
		sideOf,
		winner,
		type Match,
		type Player,
		type PlayerCode
	} from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		STATUS_LABELS,
		facilityName,
		formatDate,
		formatName,
		pointsLabel,
		scoreLine
	} from '../format.js';
	import MatchTags from './match-tags.svelte';

	/**
	 * One match on a player's profile, read from that player's side, not the signed-in player's:
	 * the result, the format and date, the score, who played with and against them (each linking to
	 * their profile), the points +/- and where it was played. Unlike `MatchRow`, the row is not a
	 * link: only the match's players can open the match page, and the names are links of their own.
	 */
	let {
		match,
		player,
		href
	}: {
		match: Match;
		/**
		 * Makes the first line (the result, format, date and score) a link to the match page. Only
		 * for the signed-in player's own matches, where the match page is theirs to act on.
		 */
		href?: string;
		/** The profile's player. Null leaves the result and points out and lists both teams. */
		player: PlayerCode | null;
	} = $props();

	const side = $derived(player ? sideOf(match, player) : null);
	const won = $derived(winner(match));
	const result = $derived(side === null || won === null ? null : won === side ? 'Won' : 'Lost');
	const mine = $derived(side === null ? [] : (side === 'a' ? match.teamA : match.teamB).players);
	const partners = $derived(mine.filter((p) => p.code !== player));
	const opponents = $derived(
		side === null ? [] : (otherSide(side) === 'a' ? match.teamA : match.teamB).players
	);
	const facility = $derived(facilityName(match));
	// Between two names. A variable, because Svelte trims a space at the edge of a tag.
	const AND = ' & ';
</script>

{#snippet names(players: readonly Player[])}
	{#each players as one, index (index)}
		{#if index > 0}{AND}{/if}
		{#if one.code}
			<Button
				href={resolve(ROUTES.player, { code: one.code })}
				variant="link"
				size="inline"
				class="text-sm wrap-anywhere"
			>
				{one.displayName}
			</Button>
		{:else}
			<span>{one.displayName}</span>
		{/if}
	{/each}
{/snippet}

<article
	id={feedRowId(match.code)}
	tabindex="-1"
	class="grid gap-1 py-4 outline-none focus-visible:focus-ring"
	data-testid="feed-row"
	data-status={match.status}
>
	<svelte:element
		this={href ? 'a' : 'div'}
		{href}
		class={[
			'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1',
			href && 'rounded-lg hover:bg-surface active:bg-surface'
		]}
		data-testid={href ? 'feed-link' : undefined}
	>
		<p class="text-secondary">
			{#if result}
				<span class={result === 'Won' ? 'font-semibold' : 'text-muted'} data-testid="feed-result">
					{result}
				</span>
				<span aria-hidden="true">·</span>
			{/if}
			<span class="font-semibold">{formatName(match.format)}</span>
			<span aria-hidden="true">·</span>
			<time datetime={match.playedOn}>{formatDate(match.playedOn)}</time>
		</p>
		<p
			class={[
				'text-secondary tabular-nums',
				match.status === 'voided' && 'line-through decoration-faint'
			]}
			data-testid="feed-score"
		>
			{scoreLine(match, side ?? 'a')}
		</p>
	</svelte:element>
	<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
		<p class="min-w-0 text-sm text-muted" data-testid="feed-players">
			{#if side === null}
				{@render names(match.teamA.players)} vs {@render names(match.teamB.players)}
			{:else if partners.length > 0}
				With {@render names(partners)} vs {@render names(opponents)}
			{:else}
				Vs {@render names(opponents)}
			{/if}
		</p>
		{#if side !== null}
			<p class="text-sm text-muted tabular-nums" data-testid="feed-points">
				{pointsLabel(pointsDifference(match.games, side))}
			</p>
		{/if}
	</div>
	{#if facility}
		<p class="text-sm text-muted wrap-anywhere" data-testid="feed-facility">{facility}</p>
	{/if}
	{#if match.status !== 'confirmed'}
		<!-- Only the player themselves is sent matches that are not confirmed. -->
		<MatchTags tags={[{ label: STATUS_LABELS[match.status], tone: match.status }]} class="mt-1" />
	{/if}
</article>
