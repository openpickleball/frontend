<script lang="ts">
	import { toast } from 'svelte-sonner';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import type { Match } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { scoringName, sentBy } from '../format.js';

	/**
	 * A match page's Details: how it was played, its Event and Club or the app that sent it,
	 * and its code to copy.
	 */
	let {
		match,
		resultsFile = null
	}: {
		match: Match;
		/**
		 * The results file that recorded the match, for its Event's organizer. Text, because this
		 * part doesn't know the organizer's pages. The Event's Uploads section links to the file.
		 */
		resultsFile?: string | null;
	} = $props();

	const app = $derived(sentBy(match));

	async function copyCode(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			toast('Match code copied');
		} catch {
			toast("Couldn't copy. Select the code and copy it by hand.");
		}
	}
</script>

<Section title="Details">
	<dl class="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-3">
		<div>
			<dt class="text-sm text-muted">Games to</dt>
			<dd class="mt-0.5">{match.gameTarget}</dd>
		</div>
		<div>
			<dt class="text-sm text-muted">Scoring</dt>
			<dd class="mt-0.5">{scoringName(match.scoringType)}</dd>
		</div>
		<!-- Only when they are unusual: most matches are win by 2 with no cap. -->
		{#if match.winBy !== 2}
			<div>
				<dt class="text-sm text-muted">Win by</dt>
				<dd class="mt-0.5">{match.winBy}</dd>
			</div>
		{/if}
		{#if match.scoreCap !== null}
			<div>
				<dt class="text-sm text-muted">Score cap</dt>
				<dd class="mt-0.5">{match.scoreCap}</dd>
			</div>
		{/if}
		<!-- Names only: players have no Event page, a Club's name isn't linked to its page, and the
		     organizer is never named.
		     Each fills its line on a phone, so one without the other leaves no empty cell. -->
		{#if match.event}
			<div class="col-span-2 lg:col-span-1">
				<dt class="text-sm text-muted">Event</dt>
				<dd class="mt-0.5 break-words">{match.event.name}</dd>
			</div>
		{/if}
		{#if app}
			<div class="col-span-2 lg:col-span-1">
				<dt class="text-sm text-muted">Sent by</dt>
				<!-- The app's owner chose the name, and it can be long, so it is cut short. -->
				<dd class="mt-0.5 line-clamp-3 break-words">{app.name}</dd>
			</div>
		{/if}
		{#if match.club}
			<div class="col-span-2 lg:col-span-1">
				<dt class="text-sm text-muted">Club</dt>
				<dd class="mt-0.5 break-words">{match.club.name}</dd>
			</div>
		{/if}
		<!-- The address uses the code, a correction gets a new one, and organizers ask for it. -->
		<div class="col-span-2 lg:col-span-1">
			<dt class="text-sm text-muted">Match code</dt>
			<dd class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
				<span class="open-code">{match.code}</span>
				<Button variant="outline" size="sm" onclick={() => copyCode(match.code)}>
					<CopyIcon aria-hidden="true" />
					Copy <span class="sr-only">match code</span>
				</Button>
			</dd>
		</div>
		{#if resultsFile}
			<div class="col-span-2 lg:col-span-1">
				<dt class="text-sm text-muted">Results file</dt>
				<dd class="mt-0.5"><span class="open-code">{resultsFile}</span></dd>
			</div>
		{/if}
	</dl>
</Section>
