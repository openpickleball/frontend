<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { EVENT_KIND_LABELS, ROUTES, type OrganizerEvent } from '#lib/domain/index.js';
	import { OrganizerMfaPrompt, session } from '#lib/features/auth/index.js';
	import { formatDate } from '#lib/features/matches/index.js';
	import { Alert, AlertAction, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		BACK_TO_EVENTS,
		EVENT_LOAD_ERROR,
		EVENT_NOT_FOUND,
		LOADING_EVENT,
		TRY_AGAIN,
		TWO_FACTOR_LINK,
		UPLOAD_RESULTS
	} from '../copy.js';
	import { AccountChanged, findOrganizerEvent } from '../services.js';
	import UploadForm from './upload-form.svelte';

	/**
	 * The Event page, `/organizer/events/{code}`: the Event and its results upload form. There is
	 * no single-Event read, so the Event comes from the list. Display only: the backend decides
	 * who may upload.
	 */
	let { code }: { code: string } = $props();

	type View =
		| { kind: 'loading' }
		| { kind: 'found'; event: OrganizerEvent }
		| { kind: 'missing' }
		| { kind: 'error' };
	let view = $state<View>({ kind: 'loading' });
	let run = 0;
	onDestroy(() => run++);

	async function load(target: string) {
		const mine = ++run;
		view = { kind: 'loading' };
		try {
			const event = await findOrganizerEvent(target);
			if (mine === run) view = event ? { kind: 'found', event } : { kind: 'missing' };
		} catch (error) {
			if (mine !== run) return;
			// An answer for an account that is gone is dropped. The effect below looks the Event up
			// again once the account signed in now is known, so the page does not stay loading.
			view = error instanceof AccountChanged ? { kind: 'loading' } : { kind: 'error' };
		}
	}

	// The Event belongs to the account signed in now. A new address, another account, or a
	// sign-out clears the Event and its form. For an account that is signed in, the lookup runs
	// once its memberships are known (the route lets members only through), never before. The
	// lookup itself runs untracked: it reads the session, which must not start it again.
	const account = $derived(session.status === 'signed_in' ? session.email : null);
	// A member: memberships known and not empty. A non-member gets no organizer request or
	// wording here, only the loading state until the route answers not found.
	const known = $derived(session.isOrganizer);
	$effect(() => {
		const target = code;
		const ready = account !== null && known;
		untrack(() => {
			if (ready) {
				void load(target);
			} else {
				run++;
				view = { kind: 'loading' };
			}
		});
	});

	const dates = (event: OrganizerEvent) =>
		event.startDate === event.endDate
			? formatDate(event.startDate)
			: `${formatDate(event.startDate)} to ${formatDate(event.endDate)}`;
	const title = $derived(view.kind === 'found' ? view.event.name : UPLOAD_RESULTS);
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

<Button
	variant="link"
	href={resolve(ROUTES.organizer)}
	class="mt-2 min-h-10 px-0 text-base font-normal text-muted"
>
	<ArrowLeftIcon class="size-4" aria-hidden="true" />{BACK_TO_EVENTS}
</Button>

<div class="pt-4">
	<h1 class="page-title">{title}</h1>
</div>

{#if view.kind === 'loading'}
	<LoadingState label={LOADING_EVENT} variant="detail" class="mt-8" />
{:else if view.kind === 'missing'}
	<p class="mt-8 max-w-md text-muted">{EVENT_NOT_FOUND}</p>
{:else if view.kind === 'error'}
	<Alert variant="destructive" class="mt-8">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{EVENT_LOAD_ERROR}</AlertTitle>
		<AlertAction>
			<Button variant="outline" size="sm" onclick={() => load(code)}>{TRY_AGAIN}</Button>
		</AlertAction>
	</Alert>
{:else}
	{@const event = view.event}
	<p class="label mt-4">{EVENT_KIND_LABELS[event.kind]} · {dates(event)}</p>
	{#if session.mfaEnrolled === false}
		<div class="mt-8 grid justify-items-start gap-4">
			<OrganizerMfaPrompt />
			<Button variant="outline" size="sm" href={resolve(ROUTES.twoFactor)}>
				{TWO_FACTOR_LINK}
			</Button>
		</div>
	{:else}
		<div class="mt-8">
			{#key event.code}
				<UploadForm {event} />
			{/key}
		</div>
	{/if}
{/if}
