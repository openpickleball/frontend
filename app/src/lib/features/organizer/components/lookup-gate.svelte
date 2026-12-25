<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
	import { ROUTES, type EventMatch, type OrganizerEvent } from '#lib/domain/index.js';
	import { OrganizerMfaPrompt, failedOnHold, session } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		EVENT_LOAD_ERROR,
		EVENT_NOT_FOUND,
		LOADING_EVENT,
		TRY_AGAIN,
		TWO_FACTOR_LINK
	} from '../copy.js';
	import { LOADING_MATCH, MATCH_LOAD_ERROR, MATCH_NOT_FOUND } from '../event-match-copy.js';
	import type { EventLookup } from '../event-lookup.svelte.js';

	/**
	 * What a page about an Event shows below its title while its lookup runs, when it finds
	 * nothing or fails, and for a member without two-factor. Otherwise the page's own content.
	 */
	let {
		lookup,
		forMatch = false,
		intro,
		children
	}: {
		lookup: EventLookup;
		/** The page is about one match, so it loads "the match". */
		forMatch?: boolean;
		/** Shown as soon as the Event is found, two-factor or not. */
		intro?: Snippet<[OrganizerEvent]>;
		children: Snippet<[OrganizerEvent, EventMatch | null]>;
	} = $props();

	const view = $derived(lookup.view);
</script>

{#snippet setUpTwoFactor()}
	<Button variant="outline" size="sm" href={resolve(ROUTES.twoFactor)}>{TWO_FACTOR_LINK}</Button>
{/snippet}

{#if view.kind === 'loading'}
	<LoadingState label={forMatch ? LOADING_MATCH : LOADING_EVENT} variant="page" />
{:else if view.kind === 'missing'}
	<p class="mt-8 max-w-md text-muted">
		{view.what === 'match' ? MATCH_NOT_FOUND : EVENT_NOT_FOUND}
	</p>
{:else if view.kind === 'error'}
	<Alert variant="destructive" class="mt-8">
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{view.what === 'match' ? MATCH_LOAD_ERROR : EVENT_LOAD_ERROR}</AlertTitle>
		{#if failedOnHold(null, view.code)}
			<AlertDescription>{AGREEMENTS_REQUIRED_MESSAGE}</AlertDescription>
		{/if}
		<AlertAction>
			<Button variant="outline" size="sm" onclick={lookup.load}>{TRY_AGAIN}</Button>
		</AlertAction>
	</Alert>
{:else}
	{@render intro?.(view.event)}
	{#if session.mfaEnrolled === false}
		{#if session.isOrganizer}
			<OrganizerMfaPrompt class="mt-8" action={setUpTwoFactor} />
		{:else}
			<!-- The page stays when a later read of the memberships fails, but the notice doesn't. -->
			<div class="mt-8">{@render setUpTwoFactor()}</div>
		{/if}
	{:else}
		{@render children(view.event, view.match)}
	{/if}
{/if}
