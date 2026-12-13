<script lang="ts">
	import { onDestroy } from 'svelte';
	import { toast } from 'svelte-sonner';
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
	import type { Match, MatchCode } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { lastChangeDay, matchBlocked } from '../change-window.js';
	import {
		BACK_TO_EVENT,
		CHANGE_TITLE,
		CORRECT_MATCH,
		KEEP_SCORE,
		MATCH_TITLE,
		SETTLES_DISPUTE,
		SETTLE_DISPUTE_LINK,
		VOIDED_NOTE,
		VOIDED_TOAST,
		VOID_MATCH,
		changeUntil
	} from '../event-match-copy.js';
	import { keepRefusal, refusalOf } from '../event-match-answers.js';
	import { EventLookup } from '../event-lookup.svelte.js';
	import type { ChangeProblem } from '../event-match-problem.js';
	import LookupGate from './lookup-gate.svelte';
	import VoidDialog from './void-dialog.svelte';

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

	const TITLE_ID = 'event-match-title';
	const REFUSED_ID = 'event-match-refused';

	let voidOpen = $state(false);
	/** Why the backend refused a change of this match. The controls would fail the same way. */
	let refused = $state<{ code: MatchCode; text: string } | null>(null);
	onDestroy(
		session.onLeaveSignedIn(() => {
			voidOpen = false;
			refused = null;
		})
	);

	function voided(match: Match) {
		lookup.showMatch(match);
		toast(VOIDED_TOAST);
	}

	function onrefused(code: MatchCode, problem: ChangeProblem) {
		refused = { code, text: problem.text };
		if (!problem.twoFactorLink) keepRefusal(code, problem.text);
		if (problem.kind === 'stale') void lookup.reread();
	}

	function focusState() {
		(document.getElementById(REFUSED_ID) ?? document.getElementById(TITLE_ID))?.focus();
	}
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
	<h1 id={TITLE_ID} tabindex="-1" class="page-title outline-none">{title}</h1>
	{#if found}
		<MatchTags tags={[{ label: STATUS_LABELS[found.status], tone: found.status }]} />
	{/if}
</div>

<LookupGate {lookup} forMatch>
	{#snippet children(event, match)}
		{#if match}
			{@const blocked = matchBlocked(event, match)}
			{@const refusal = refused?.code === match.code ? refused.text : refusalOf(match.code)}
			{#if match.status === 'voided'}
				<p class="mt-4 max-w-md text-muted">{VOIDED_NOTE}</p>
			{/if}
			<Scoreboard match={{ ...match, viewerSide: null }} />
			<MatchDetails {match} resultsFile={match.resultsFile} />
			{#if match.status !== 'voided'}
				<Section title={CHANGE_TITLE}>
					<div class="grid max-w-md justify-items-start gap-4">
						{#if refusal}
							<p id={REFUSED_ID} tabindex="-1" class="text-muted outline-none">{refusal}</p>
						{:else if blocked}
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
							<div class="flex flex-wrap gap-3">
								<Button
									variant="outline"
									href={resolve('/organizer/events/[code]/matches/[match]/correct', {
										code: event.code,
										match: match.code
									})}
								>
									{CORRECT_MATCH}
								</Button>
								<Button variant="outline" onclick={() => (voidOpen = true)}>{VOID_MATCH}</Button>
							</div>
						{/if}
					</div>
				</Section>
			{/if}
		{/if}
	{/snippet}
</LookupGate>

<!-- Outside the gate, so a refusal stays on screen while the match is read again. One per account:
     what one member entered, and the answer to it, are not for the next. -->
{#if found}
	{@const code = found.code}
	{#key session.email}
		<VoidDialog
			bind:open={voidOpen}
			{code}
			onvoided={voided}
			onrefused={(problem) => onrefused(code, problem)}
			onclosed={focusState}
		/>
	{/key}
{/if}
