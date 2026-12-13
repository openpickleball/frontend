<script lang="ts">
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import {
		MatchDetails,
		MatchTags,
		STATUS_LABELS,
		Scoreboard,
		formatDate,
		formatDayMonth,
		formatName,
		matchSubtitle
	} from '#lib/features/matches/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { lastChangeDay, matchBlocked } from '../change-window.js';
	import {
		BACK_TO_EVENT,
		CHANGE_TITLE,
		KEEP_SCORE,
		MATCH_TITLE,
		SETTLES_DISPUTE,
		SETTLE_DISPUTE_LINK,
		VOIDED_NOTE,
		changeUntil
	} from '../event-match-copy.js';
	import { EventLookup } from '../event-lookup.svelte.js';
	import LookupGate from './lookup-gate.svelte';

	/**
	 * One match of an Event for the Event's organizer, `/organizer/events/{code}/matches/{match}`.
	 * It reads the same for a member who played: team A first, the match's own status, no "you".
	 */
	let { code, match: matchCode }: { code: string; match: string } = $props();

	const lookup = new EventLookup(() => ({ event: code, match: matchCode }));
	const found = $derived(lookup.view.kind === 'found' ? lookup.view.match : null);
	const title = $derived(found ? matchSubtitle(found) : MATCH_TITLE);
	const tab = $derived(
		found ? `${formatName(found.format)}, ${formatDayMonth(found.playedOn)}` : MATCH_TITLE
	);
</script>

<svelte:head>
	<title>{tab} · OPEN Pickleball</title>
</svelte:head>

<Button
	variant="link"
	href={resolve('/organizer/events/[code]', { code })}
	class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
>
	<ArrowLeftIcon class="size-4" aria-hidden="true" />{BACK_TO_EVENT}
</Button>

<div class="flex flex-wrap items-center gap-x-4 gap-y-2 pt-4">
	<h1 class="page-title">{title}</h1>
	{#if found}
		<MatchTags tags={[{ label: STATUS_LABELS[found.status], tone: found.status }]} />
	{/if}
</div>

<LookupGate {lookup} forMatch>
	{#snippet children(event, match)}
		{#if match}
			{@const blocked = matchBlocked(event, match)}
			{#if match.status === 'voided'}
				<p class="mt-4 max-w-md text-muted">{VOIDED_NOTE}</p>
			{/if}
			<Scoreboard match={{ ...match, viewerSide: null }} />
			<MatchDetails {match} resultsFile={match.resultsFile} />
			{#if match.status !== 'voided'}
				<Section title={CHANGE_TITLE}>
					<div class="grid max-w-md justify-items-start gap-4">
						{#if blocked}
							<p class="text-muted">{blocked}</p>
						{:else}
							{#if match.status === 'disputed'}
								<p>{SETTLES_DISPUTE}</p>
								<p>
									{KEEP_SCORE}
									<Button
										variant="link"
										size="inline"
										href={resolve('/matches/[code]', { code: match.code })}
									>
										{SETTLE_DISPUTE_LINK}
									</Button>
								</p>
							{/if}
							<p class="text-muted">{changeUntil(formatDate(lastChangeDay(event)))}</p>
						{/if}
					</div>
				</Section>
			{/if}
		{/if}
	{/snippet}
</LookupGate>
