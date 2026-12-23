<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { organizerTrail } from '../trail.js';
	import { EVENT_KIND_LABELS, type OrganizerEvent } from '#lib/domain/index.js';
	import { formatDate } from '#lib/features/matches/index.js';
	import { UPLOAD_RESULTS } from '../copy.js';
	import { EventLookup } from '../event-lookup.svelte.js';
	import LookupGate from './lookup-gate.svelte';
	import UploadForm from './upload-form.svelte';

	/**
	 * The Event page, `/organizer/events/{code}`: the Event, its results upload form, and below it
	 * what the route adds (`matches`, the Uploads and Matches sections). While a chosen file is
	 * reviewed the review takes the place of them all, and the sections are made again after it, so
	 * they are fresh. Display only: the backend decides who may upload.
	 */
	let { code, matches }: { code: string; matches?: Snippet<[OrganizerEvent]> } = $props();

	const lookup = new EventLookup(() => ({ event: code }));

	let reviewing = $state(false);

	const dates = (event: OrganizerEvent) =>
		event.startDate === event.endDate
			? formatDate(event.startDate)
			: `${formatDate(event.startDate)} to ${formatDate(event.endDate)}`;
	const title = $derived(lookup.view.kind === 'found' ? lookup.view.event.name : UPLOAD_RESULTS);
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
			<div class="mt-8">
				<UploadForm {event} bind:reviewing />
			</div>
			{#if !reviewing}{@render matches?.(event)}{/if}
		{/key}
	{/snippet}
</LookupGate>
