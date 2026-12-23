<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ROUTES, type MatchCode } from '#lib/domain/index.js';
	import {
		MATCH_THANKS,
		RecordMatchForm,
		withThanks,
		type SubmitResult
	} from '#lib/features/record-match/index.js';
	import { rememberMatch } from '#lib/features/matches/index.js';
	import { offlineQueue, oldCopyNotDeletedText } from '#lib/features/offline/index.js';
	import { OwnCodeGate } from '#lib/features/players/index.js';
	import { SimpleRecord, simpleView } from '#lib/features/simple-view/index.js';

	// A refused queued match the player chose to fix, from "Fix and record again".
	const fixing = $derived.by(() => {
		const id = page.url.searchParams.get('fix');
		return id ? (offlineQueue.refused.find((item) => item.id === id) ?? null) : null;
	});

	/** The fixed match is recorded or queued again, so its old copy goes. */
	function doneFixing() {
		if (!fixing) return;
		offlineQueue.remove(fixing.id).catch(() => toast(oldCopyNotDeletedText));
	}

	async function recorded(result: SubmitResult) {
		doneFixing();
		toast(MATCH_THANKS ? withThanks('Match submitted') : 'Match recorded');
		// Hand the match to its page so it opens from the cache. The backend recorded the player's
		// team confirmation with the match, so it waits on the other team only.
		rememberMatch(result.match);
		await goto(resolve('/matches/[code]', { code: result.match.code }));
	}

	/** The player said it is the match already on OPEN, so nothing was sent. */
	async function same(code: MatchCode) {
		doneFixing();
		await goto(resolve('/matches/[code]', { code }));
	}

	/**
	 * Simple view's form names the fixed copy each send was for (frontend#761), so the page forgets
	 * that one, never the one the address names when the answer lands: the player may be fixing
	 * another by then, or have left.
	 */
	function forgetFix(fixId?: string) {
		if (!fixId) return;
		offlineQueue.remove(fixId).catch(() => toast(oldCopyNotDeletedText));
	}

	/**
	 * Simple view's form shows its own ending: the page only forgets the fixed copy, and hands a
	 * recorded match to its page so "See the match" opens it from the cache.
	 */
	function simpleRecorded(result: SubmitResult, fixId?: string) {
		forgetFix(fixId);
		rememberMatch(result.match);
	}

	async function simpleSame(code: MatchCode, fixId?: string) {
		forgetFix(fixId);
		await goto(resolve('/matches/[code]', { code }));
	}

	async function queued() {
		doneFixing();
		toast("No connection. Match saved on this device, and we'll send it when you're back online.");
		await goto(resolve(ROUTES.home));
	}
</script>

<svelte:head>
	<title>Record a match · OPEN Pickleball</title>
</svelte:head>

{#if simpleView.active}
	<!-- Simple view's form brings its own title. It keys its form on the fixed match itself, so its
		ending outlives the fixed copy, which goes once the match is sent. -->
	<OwnCodeGate reloadOnOpen fallbackClass="mt-8" signedOut="Sign in to record a match.">
		{#snippet children(own)}
			{#key own}
				<SimpleRecord
					{own}
					fixing={fixing?.problem
						? { id: fixing.id, form: fixing.form, fields: fixing.problem.fields }
						: null}
					onrecorded={simpleRecorded}
					onqueued={forgetFix}
					onsame={simpleSame}
				/>
			{/key}
		{/snippet}
	</OwnCodeGate>
{:else}
	<div class="pt-4">
		<h1 class="page-title">Record a match</h1>
	</div>

	<!-- The form starts with a section, which brings its own space above. -->
	<div class="max-w-2xl">
		<OwnCodeGate reloadOnOpen fallbackClass="mt-8" signedOut="Sign in to record a match.">
			{#snippet children(own)}
				{#key `${own}|${fixing?.id ?? ''}`}
					<RecordMatchForm
						{own}
						onrecorded={recorded}
						onqueued={queued}
						onsame={same}
						fixing={fixing?.problem
							? { form: fixing.form, fields: fixing.problem.fields }
							: undefined}
					/>
				{/key}
			{/snippet}
		</OwnCodeGate>
	</div>
{/if}
