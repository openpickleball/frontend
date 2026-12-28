<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { loadAccountState, session } from '#lib/features/auth/index.js';
	import { ClubsSection } from '#lib/features/clubs/index.js';
	import { OrganizerDisputes } from '#lib/features/matches/index.js';
	import {
		EVENTS_TITLE,
		ListUnread,
		ORGANIZERS_ERROR,
		OrganizerEvents,
		PAGE_TITLE,
		YourOrganizers
	} from '#lib/features/organizer/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let heading = $state<HTMLElement | null>(null);
	let content = $state<HTMLDivElement | null>(null);
	const focusContent = () => content?.focus();

	/** The read of the memberships failed, or the updated terms held it and the app has none. */
	const organizersUnread = $derived(
		session.organizersFailed || (session.organizers === null && session.organizersHeld)
	);

	// A read of the memberships and the clubs (after a refusal, say) that finds neither takes the
	// page away: the load runs again and answers not found. Once per loss: the load may retry a failed
	// read of the memberships, and a retry that fails too writes another empty list, which must not run
	// the load yet again. A role coming back arms it again. It waits until both lists are known, or held
	// back. Clubs that could not be read stay unknown, so they never take the page away.
	let reloaded = false;
	$effect(() => {
		const known =
			(session.organizers !== null || session.organizersHeld) &&
			(session.clubs !== null || session.clubsHeld);
		if (session.canOrganize) {
			reloaded = false;
		} else if (known && !reloaded) {
			reloaded = true;
			void invalidateAll();
		}
	});
</script>

<svelte:head>
	<title>{PAGE_TITLE} · OPEN Pickleball</title>
</svelte:head>

<h1 class="page-title outline-none" tabindex="-1" bind:this={heading}>{PAGE_TITLE}</h1>

<div bind:this={content} tabindex="-1" class="outline-none">
	{#if session.isOrganizer}
		<OrganizerEvents page={data.page} />

		<!-- After the Events: before them, the Events would read as part of this section. -->
		<OrganizerDisputes />

		<YourOrganizers onlast={() => heading?.focus()} />
	{:else if organizersUnread}
		<Section title={EVENTS_TITLE}>
			<ListUnread
				message={ORGANIZERS_ERROR}
				held={!session.organizersFailed}
				read={loadAccountState}
				onretried={focusContent}
			/>
		</Section>
	{/if}
</div>

<ClubsSection />
