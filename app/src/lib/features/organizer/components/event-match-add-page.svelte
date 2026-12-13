<script lang="ts">
	import { onDestroy } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import type { OrganizerEvent } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import {
		RecordMatchForm,
		blankOrganizerDraft,
		type OrganizerForm,
		type SubmitResult
	} from '#lib/features/record-match/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { addBlocked } from '../change-window.js';
	import { keepMatch } from '../event-match-answers.js';
	import {
		ADDED_OTHER_EVENT_TOAST,
		ADDED_REPEAT_TOAST,
		ADDED_REPORT_TOAST,
		ADDED_TOAST,
		ADD_MATCH,
		ADD_NOTE,
		BACK_TO_EVENT
	} from '../event-match-copy.js';
	import { explainRefusal, formDates, startingDate } from '../event-match-form.js';
	import { EventLookup } from '../event-lookup.svelte.js';
	import { addEventMatch } from '../services.js';
	import LookupGate from './lookup-gate.svelte';

	/**
	 * Adds a match to an Event, `/organizer/events/{code}/matches/new`, with the record form in its
	 * `organizer` mode. Display only: the backend decides who may add one.
	 */
	let { code }: { code: string } = $props();

	const lookup = new EventLookup(() => ({ event: code }));
	/** Long enough to read: it is the only place that says where the match went. */
	const REPORT_TOAST_MS = 15_000;

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/**
	 * The form, once the Event is found. It stays if the Event closes while it is filled in, and it
	 * is for that Event and account only: its `send` adds to them.
	 */
	let started = $state.raw<{ for: string; form: OrganizerForm } | null>(null);
	onDestroy(session.onLeaveSignedIn(() => (started = null)));
	$effect.pre(() => {
		const { view } = lookup;
		if (view.kind !== 'found') return;
		const key = `${session.email}|${view.event.code}`;
		if (started?.for === key || addBlocked(view.event)) return;
		started = { for: key, form: formFor(view.event) };
	});

	const form = $derived(
		lookup.view.kind === 'found' && started?.for === `${session.email}|${lookup.view.event.code}`
			? started.form
			: null
	);

	let created = true;
	function formFor(event: OrganizerEvent): OrganizerForm {
		return {
			asksReason: false,
			dates: formDates(event),
			draft: blankOrganizerDraft(startingDate(event)),
			playerNotes: [],
			submitNote: ADD_NOTE,
			send: async (input) => {
				const answer = await addEventMatch(event.code, input);
				created = answer.created;
				return { match: answer.match };
			},
			explain: (cause) => explainRefusal(cause, 'add')
		};
	}

	async function added({ match }: SubmitResult, event: OrganizerEvent) {
		// A report of the players keeps no Event, and a match of another Event keeps that one.
		if (match.event?.code !== event.code) {
			toast(match.event ? ADDED_OTHER_EVENT_TOAST : ADDED_REPORT_TOAST, {
				duration: REPORT_TOAST_MS
			});
			if (!destroyed) await goto(resolve('/organizer/events/[code]', { code: event.code }));
			return;
		}
		toast(created ? ADDED_TOAST : ADDED_REPEAT_TOAST);
		if (destroyed) return;
		// Only a new match surely came from no results file.
		if (created) keepMatch(match);
		await goto(
			resolve('/organizer/events/[code]/matches/[match]', { code: event.code, match: match.code })
		);
	}
</script>

<svelte:head>
	<title>{ADD_MATCH} · OPEN Pickleball</title>
</svelte:head>

<Button
	variant="link"
	href={resolve('/organizer/events/[code]', { code })}
	class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
>
	<ArrowLeftIcon class="size-4" aria-hidden="true" />{BACK_TO_EVENT}
</Button>

<div class="pt-4">
	<h1 class="page-title">{ADD_MATCH}</h1>
</div>

<LookupGate {lookup}>
	{#snippet children(event)}
		<p class="label mt-4">{event.name}</p>
		{#if form}
			{#key form}
				<RecordMatchForm organizer={form} onrecorded={(result) => void added(result, event)} />
			{/key}
		{:else}
			<p class="mt-8 max-w-md text-muted">{addBlocked(event)}</p>
		{/if}
	{/snippet}
</LookupGate>
