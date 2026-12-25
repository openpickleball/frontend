<script lang="ts">
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { organizerTrail } from '../trail.js';
	import { EVENT_KIND_LABELS, type OrganizerEvent } from '#lib/domain/index.js';
	import { formatDate } from '#lib/features/matches/index.js';
	import { EVENT_TITLE, UPLOAD_ANCHOR } from '../copy.js';
	import { EventLookup } from '../event-lookup.svelte.js';
	import LookupGate from './lookup-gate.svelte';
	import UploadForm from './upload-form.svelte';

	/**
	 * The Event page, `/organizer/events/{code}`: the Event, then the sections the route adds around
	 * its results upload form, `matches` above it and `uploads` below. While a chosen file is reviewed
	 * the review takes the place of them all (`UploadForm`). Display only: the backend decides who may
	 * upload.
	 */
	let {
		code,
		matches,
		uploads
	}: {
		code: string;
		matches?: Snippet<[OrganizerEvent]>;
		uploads?: Snippet<[OrganizerEvent]>;
	} = $props();

	const lookup = new EventLookup(() => ({ event: code }));

	/**
	 * A link to the form opens the page before the Event is read, so there is no form to scroll to
	 * yet. The page goes there itself once it shows. Not for Back or Forward, also not when the
	 * browser loads the whole page again for it: an organizer who opened a match from the list
	 * wants the list back.
	 */
	let formWanted = $state(false);
	let formSection = $state<HTMLElement | null>(null);
	afterNavigate(({ type, to }) => {
		const back =
			type === 'popstate' ||
			(type === 'enter' &&
				(performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]).some(
					(one) => one.type === 'back_forward'
				));
		formWanted = !back && to?.url.hash === `#${UPLOAD_ANCHOR}`;
	});
	$effect(() => {
		if (!formWanted || !formSection) return;
		formWanted = false;
		formSection.scrollIntoView();
		formSection.focus({ preventScroll: true });
	});

	const dates = (event: OrganizerEvent) =>
		event.startDate === event.endDate
			? formatDate(event.startDate)
			: `${formatDate(event.startDate)} to ${formatDate(event.endDate)}`;
	const title = $derived(lookup.view.kind === 'found' ? lookup.view.event.name : EVENT_TITLE);
</script>

<svelte:head>
	<title>{title} · OPEN Pickleball</title>
</svelte:head>

<Trail items={organizerTrail({ label: title })} />

<div class="pt-4">
	<h1 class="page-title">{title}</h1>
</div>

<LookupGate {lookup}>
	{#snippet intro(event)}
		<p class="label mt-4">{EVENT_KIND_LABELS[event.kind]} · {dates(event)}</p>
	{/snippet}
	{#snippet children(event)}
		{#key event.code}
			<UploadForm {event} bind:section={formSection}>
				{#snippet above()}{@render matches?.(event)}{/snippet}
				{#snippet below()}{@render uploads?.(event)}{/snippet}
			</UploadForm>
		{/key}
	{/snippet}
</LookupGate>
