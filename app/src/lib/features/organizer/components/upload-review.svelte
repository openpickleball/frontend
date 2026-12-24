<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Label } from '#lib/ui/label/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import { Tabs, TabsContent, TabsList, TabsTrigger } from '#lib/ui/tabs/index.js';
	import { GAME_TARGET_LABEL, LOCATION_SHOWN, targetPoints } from '../copy.js';
	import {
		NOTHING_RECORDED,
		NOT_LINED_UP,
		REVIEW_FILE,
		REVIEW_TABS,
		REVIEW_TITLE,
		TABS_LABEL,
		onlyWarned,
		rowNumber,
		tabName,
		type ReviewTab
	} from '../review-copy.js';
	import { firstTab, reviewGroups, type ReviewRow } from '../review-rows.js';
	import type { Review, UploadFormError } from '../upload-form.svelte.js';
	import MatchTable from './match-table.svelte';
	import ReviewBar from './review-bar.svelte';
	import UploadProblem from './upload-problem.svelte';

	/**
	 * What a chosen file would record, before it does: its own rows beside the backend's results, in
	 * a tab per result, and a bar with Record and Cancel. A cell of the file shows as text only, and
	 * leaves this page in no other way than the upload itself.
	 */
	let {
		review,
		problem,
		busy,
		closed,
		unsure,
		onrecord,
		oncancel
	}: {
		review: Review;
		/** Why the last recording was refused. */
		problem: UploadFormError | null;
		busy: boolean;
		closed: boolean;
		/** The file may be recorded already, so the review doesn't say that nothing is. */
		unsure: boolean;
		onrecord: () => void;
		oncancel: () => void;
	} = $props();

	// The form makes a new one of this component for each check.
	let tab = $state<string>(untrack(() => firstTab(review.preview)));
	let warnedOnly = $state(false);
	let section = $state<HTMLElement | null>(null);

	onMount(() => {
		// The form was in view where the rows are now, so start at the top of them.
		section?.scrollIntoView({ block: 'start' });
		section?.focus({ preventScroll: true });
	});

	const details = $derived([
		{ label: REVIEW_FILE, value: review.sent.file.name },
		{ label: GAME_TARGET_LABEL, value: targetPoints(review.sent.gameTarget) },
		...(review.sent.location ? [{ label: LOCATION_SHOWN, value: review.sent.location }] : [])
	]);
	const rowsOf = (id: ReviewTab): ReviewRow[] => review.rows.rows.filter((row) => row.tab === id);
</script>

{#snippet plainRows(rows: readonly ReviewRow[])}
	<ul class="divide-y divide-line">
		{#each rows as row, index (index)}
			<li class="grid gap-1 py-2">
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-semibold text-secondary">{rowNumber(row.row)}</span>
					{#each row.badges as badge (badge.label)}
						<Badge variant={badge.variant}>{badge.label}</Badge>
					{/each}
				</div>
				{#each row.notes as note, index (index)}
					<p class="max-w-md wrap-anywhere">{note}</p>
				{/each}
			</li>
		{/each}
	</ul>
{/snippet}

<div>
	<Section title={REVIEW_TITLE} bind:ref={section} tabindex={-1} class="mt-8 outline-none">
		<div class="grid gap-8">
			<div class="grid gap-4">
				{#if !unsure}<p>{NOTHING_RECORDED}</p>{/if}
				<dl class="grid gap-1">
					{#each details as { label, value } (label)}
						<div class="flex flex-wrap gap-x-2">
							<dt class="text-base text-muted">{label}</dt>
							<dd class="min-w-0 text-base wrap-anywhere text-secondary">{value}</dd>
						</div>
					{/each}
				</dl>
			</div>
			{#if problem}<UploadProblem {problem} />{/if}
			{#if !review.rows.matched}<p class="max-w-md">{NOT_LINED_UP}</p>{/if}
			<Tabs bind:value={tab}>
				<TabsList aria-label={TABS_LABEL}>
					{#each REVIEW_TABS as { id, label, count } (id)}
						<TabsTrigger value={id}>{tabName(label, count(review.preview))}</TabsTrigger>
					{/each}
				</TabsList>
				{#each REVIEW_TABS as { id, label, empty } (id)}
					<TabsContent value={id}>
						<!-- Only the rows of the tab that is on are in the page: there can be 1000. -->
						{#if tab === id}
							{const all = $derived(rowsOf(id))}
							{const warned = $derived(all.filter((row) => row.warned))}
							{const filters = $derived(
								id === 'ready' && warned.length > 0 && warned.length < all.length
							)}
							{const rows = $derived(filters && warnedOnly ? warned : all)}
							{#if filters}
								<div class="mb-4 flex items-center gap-3">
									<Switch id="review-warned" bind:checked={warnedOnly} />
									<Label for="review-warned">{onlyWarned(warned.length)}</Label>
								</div>
							{/if}
							{#if rows.length === 0}
								<p>{empty}</p>
							{:else if review.rows.matched}
								<MatchTable {label} groups={reviewGroups(rows)} noWinners={id === 'failed'} />
							{:else}
								{@render plainRows(rows)}
							{/if}
						{/if}
					</TabsContent>
				{/each}
			</Tabs>
		</div>
	</Section>
	<ReviewBar preview={review.preview} {busy} {closed} {onrecord} {oncancel} />
</div>
