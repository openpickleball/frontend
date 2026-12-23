<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { EventLookup } from '../event-lookup.svelte.js';
	import { eventTrail } from '../trail.js';
	import { UPLOAD_TITLE } from '../upload-copy.js';
	import LookupGate from './lookup-gate.svelte';
	import UploadMatches from './upload-matches.svelte';

	/**
	 * One results file of an Event for any member of its organizer,
	 * `/organizer/events/{code}/uploads/{file}`. The report at `/organizer/results-files/{code}` is
	 * for the member who uploaded it.
	 */
	let { code, file }: { code: string; file: string } = $props();

	const lookup = new EventLookup(() => ({ event: code }));
	const TITLE_ID = 'upload-title';
</script>

<svelte:head>
	<title>{UPLOAD_TITLE} · OPEN Pickleball</title>
</svelte:head>

<Trail items={eventTrail(code, { label: UPLOAD_TITLE })} />

<div class="pt-4">
	<h1 id={TITLE_ID} tabindex="-1" class="page-title outline-none">{UPLOAD_TITLE}</h1>
</div>

<LookupGate {lookup}>
	{#snippet children(event)}
		<!-- One per account, Event and file: what is read or typed for one is not for the next. -->
		{#key `${session.email}|${event.code}|${file}`}
			<UploadMatches {event} {file} focusTitle={() => document.getElementById(TITLE_ID)?.focus()} />
		{/key}
	{/snippet}
</LookupGate>
