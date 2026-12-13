<script lang="ts">
	import { onDestroy } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import type { EventMatch, MatchInput, OrganizerEvent } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { MatchTags, STATUS_LABELS, matchSubtitle } from '#lib/features/matches/index.js';
	import {
		RecordMatchForm,
		organizerDraft,
		type OrganizerForm,
		type SubmitResult
	} from '#lib/features/record-match/index.js';
	import { matchBlocked } from '../change-window.js';
	import { keepMatch, keepRefusal, refusalOf } from '../event-match-answers.js';
	import {
		CORRECTED_PENDING_TOAST,
		CORRECTED_TOAST,
		CORRECT_MATCH,
		LEFT_OUT_NOTE,
		PRIVATE_PLAYER_NOTE,
		VOIDED_NOTE,
		correctNote
	} from '../event-match-copy.js';
	import { formDates, explainRefusal } from '../event-match-form.js';
	import { EventLookup } from '../event-lookup.svelte.js';
	import { correctEventMatch } from '../services.js';
	import LookupGate from './lookup-gate.svelte';

	/**
	 * Corrects a match of an Event, `/organizer/events/{code}/matches/{match}/correct`, with the
	 * record form in its `organizer` mode. Display only: the backend decides who may correct it.
	 */
	let { code, match: matchCode }: { code: string; match: string } = $props();

	const lookup = new EventLookup(() => ({ event: code, match: matchCode }));
	const found = $derived(lookup.view.kind === 'found' ? lookup.view.match : null);

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/**
	 * The match each form was opened for. It stays when a refusal reads the match again. A match
	 * whose change was refused before gets none: it would fail the same way.
	 */
	let started = $state.raw<{ for: string; match: EventMatch; form: OrganizerForm } | null>(null);
	onDestroy(session.onLeaveSignedIn(() => (started = null)));
	$effect.pre(() => {
		const { view } = lookup;
		if (view.kind !== 'found' || !view.match) return;
		const key = `${session.email}|${view.match.code}`;
		if (started?.for === key || view.match.status === 'voided') return;
		if (refusalOf(view.match.code) || matchBlocked(view.event, view.match)) return;
		started = { for: key, match: view.match, form: formFor(view.event, view.match) };
	});
	const form = $derived(
		started && found && started.for === `${session.email}|${found.code}` ? started.form : null
	);

	function formFor(event: OrganizerEvent, match: EventMatch): OrganizerForm {
		const hidden = [...match.teamA.players, ...match.teamB.players].some((one) => !one.code);
		return {
			asksReason: true,
			dates: formDates(event),
			draft: organizerDraft(match),
			playerNotes: hidden ? [PRIVATE_PLAYER_NOTE, LEFT_OUT_NOTE] : [LEFT_OUT_NOTE],
			submitNote: match.status === 'voided' ? '' : correctNote(match.status),
			send: async (input: MatchInput, reason: string) => ({
				match: await correctEventMatch(match.code, input, reason)
			}),
			explain: (cause) =>
				explainRefusal(cause, 'change', (problem) => {
					if (!problem.twoFactorLink) keepRefusal(match.code, problem.text);
					if (problem.kind === 'stale') void lookup.reread();
				})
		};
	}

	async function corrected({ match }: SubmitResult) {
		toast(match.status === 'pending' ? CORRECTED_PENDING_TOAST : CORRECTED_TOAST);
		if (destroyed) return;
		keepMatch(match);
		await goto(resolve('/organizer/events/[code]/matches/[match]', { code, match: match.code }));
	}
</script>

<svelte:head>
	<title>{CORRECT_MATCH} · OPEN Pickleball</title>
</svelte:head>

<Trail
	items={[
		{ label: 'Events', href: resolve(ROUTES.organizer) },
		{ label: 'Event', href: resolve('/organizer/events/[code]', { code }) },
		{
			label: 'Match',
			href: resolve('/organizer/events/[code]/matches/[match]', { code, match: matchCode })
		},
		{ label: CORRECT_MATCH }
	]}
/>

<div class="pt-4">
	<h1 class="page-title">{CORRECT_MATCH}</h1>
</div>

<LookupGate {lookup} forMatch>
	{#snippet children(event, match)}
		{#if match}
			<div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
				<p class="label">{matchSubtitle(match)}</p>
				<MatchTags tags={[{ label: STATUS_LABELS[match.status], tone: match.status }]} />
			</div>
			{#if form}
				{#key form}
					<RecordMatchForm organizer={form} onrecorded={corrected} />
				{/key}
			{:else}
				<p class="mt-8 max-w-md text-muted">
					{match.status === 'voided'
						? VOIDED_NOTE
						: (refusalOf(match.code) ?? matchBlocked(event, match))}
				</p>
			{/if}
		{/if}
	{/snippet}
</LookupGate>
