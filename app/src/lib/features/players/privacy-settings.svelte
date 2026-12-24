<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription } from '#lib/ui/alert/index.js';
	import { Field, FieldDescription, FieldLabel } from '#lib/ui/field/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import { Section, SectionLink } from '#lib/ui/section/index.js';
	import {
		CITY_REGION_FROM_18,
		RANKING_ROWS,
		lockedOff,
		privacyNote,
		privacyRows,
		withCommunity
	} from './settings.js';
	import type { Privacy, PrivacyKey } from './types.js';

	let {
		privacy,
		displayName,
		nameLocked,
		pictureRelevant,
		error,
		focusId = '',
		onchange
	}: {
		privacy: Privacy;
		/** The name other players see, as the backend built it. */
		displayName: string;
		/** The backend's `name_format_locked`: the name stays "First L." (13 to 17). */
		nameLocked: boolean;
		/**
		 * The player has a picture or may add one, so the Profile picture switch shows. Otherwise
		 * it is left out, as it is while pictures are off.
		 */
		pictureRelevant: boolean;
		/** Why the last change was not saved, or `null`. */
		error: string | null;
		/**
		 * The id of a switch, such as `privacy-age_group`, to scroll to and focus once it shows. How
		 * community stats work links to each one.
		 */
		focusId?: string;
		onchange: <K extends PrivacyKey>(key: K, value: Privacy[K]) => void;
	} = $props();

	const initial = $derived(nameLocked || privacy.name === 'first_last_initial');

	let root = $state<HTMLElement | null>(null);
	// The switches show only after the settings are read, so the browser finds nothing to scroll to
	// when the page opens. Runs again only for another id, never when a switch changes.
	$effect(() => {
		if (focusId) void reveal(focusId, root);
	});

	async function reveal(id: string, within: HTMLElement | null) {
		await tick();
		const control = [...(within?.querySelectorAll('button') ?? [])].find((el) => el.id === id);
		const row = control?.closest('li');
		if (!control || !row) return;
		row.scrollIntoView({ block: 'center' });
		// A disabled switch takes no focus, so its row does: it says why the switch is off.
		(control.disabled ? row : control).focus({ preventScroll: true, focusVisible: true });
	}
</script>

<div class="grid gap-4" bind:this={root}>
	{#if error}
		<Alert variant="destructive" class="max-w-md">
			<AlertDescription>{error}</AlertDescription>
		</Alert>
	{/if}

	<div class="mb-4 grid max-w-md gap-2" data-testid="community-stats-intro">
		<p class="text-muted">
			{#if nameLocked}
				Community stats are charts about OPEN as a whole. Charts about players never count anyone
				under 18.
			{:else}
				Some of these settings also decide whether community stats count you. Those are charts about
				OPEN as a whole. Three count players so far: how ratings are spread, ratings by age and
				ratings by gender.
			{/if}
		</p>
		<div>
			<SectionLink href={resolve(ROUTES.communityStats)}>How community stats work</SectionLink>
		</div>
	</div>

	<ul class="grid max-w-md divide-y divide-line border-t border-line">
		<!--
			The name comes from sign-up and can't be changed, only how the last name shows. The
			backend builds the name and sends it back, so the app never works it out. The lock is the
			backend's (13 to 17), which also refuses the full name: the disabled switch is only a
			convenience.
		-->
		<li class="flex items-center justify-between gap-4 py-3">
			<Field class="gap-0.5">
				<FieldLabel for="privacy-name" class="font-semibold">
					Show my last name as an initial
				</FieldLabel>
				<FieldDescription id="privacy-name-state">Shown as {displayName}</FieldDescription>
				{#if nameLocked}
					<FieldDescription id="privacy-name-note">
						This stays on until you turn 18.
					</FieldDescription>
				{/if}
			</Field>
			<Switch
				id="privacy-name"
				checked={initial}
				disabled={nameLocked}
				aria-describedby={nameLocked
					? 'privacy-name-state privacy-name-note'
					: 'privacy-name-state'}
				onCheckedChange={(on) => onchange('name', on ? 'first_last_initial' : 'full')}
			/>
		</li>
		{#each privacyRows(pictureRelevant) as row (row.key)}
			{const shown = $derived(privacy[row.key] === 'signed_in')}
			<!--
				The name lock is the backend's own "13 to 17" answer, so the app never works out an age.
				The backend refuses widening a locked setting anyway: the disabled switch is only a
				convenience.
			-->
			{const note = $derived(privacyNote(row.key, shown, nameLocked))}
			<li tabindex="-1" class="flex items-center justify-between gap-4 py-3">
				<Field class="gap-0.5">
					<FieldLabel for="privacy-{row.key}" class="font-semibold">{row.label}</FieldLabel>
					<FieldDescription id="privacy-{row.key}-state">
						{shown ? 'Signed-in players' : 'Only me'}
					</FieldDescription>
					{#if note}
						<FieldDescription id="privacy-{row.key}-note">{note}</FieldDescription>
					{/if}
				</Field>
				<Switch
					id="privacy-{row.key}"
					checked={shown}
					disabled={lockedOff(row.key, shown, nameLocked)}
					aria-describedby={note
						? `privacy-${row.key}-state privacy-${row.key}-note`
						: `privacy-${row.key}-state`}
					onCheckedChange={(on) => onchange(row.key, on ? 'signed_in' : 'private')}
				/>
			</li>
		{/each}
		<!--
			Every signed-in player sees these, minors included (backend ADR 0097), so they have no
			switch. The mixed, men's and women's doubles ratings and their history rows follow Gender
			(`_shown_formats`), so the row names only singles and doubles.
		-->
		<li class="grid gap-0.5 py-3" data-testid="privacy-history-fixed">
			<span class="font-semibold text-secondary">Matches and ratings</span>
			<span class="text-sm text-muted">Signed-in players</span>
			<span class="text-sm text-muted">
				Your confirmed matches, rating history and singles and doubles ratings. Always shown to
				signed-in players. Your mixed, men's and women's doubles ratings follow Gender above.
			</span>
		</li>
	</ul>

	<Section title="Rankings" class="mt-8 max-w-md">
		<p class="text-muted">Leaving a ranking doesn't change your rating or hide your matches.</p>
		<!--
			The backend decides who is listed and applies these (ADR 0077): the app only reads and saves
			them. The main switch rules the area one, so it goes off with it. Nobody aged 13 to 17 is
			in a ranking: the backend refuses turning the main switch on before 18 (ADR 0097), so it is
			locked off like Player search, and the area one goes off with it.
		-->
		<ul class="mt-4 grid divide-y divide-line border-b border-line">
			{#each RANKING_ROWS as row (row.key)}
				{const saved = $derived(privacy[row.key] === 'signed_in')}
				{const inheritsOff = $derived(row.key !== 'ranking' && privacy.ranking === 'private')}
				{const areaNeedsPlace = $derived(
					row.key === 'area_ranking' && privacy.city_region === 'private'
				)}
				<!--
					The status says whether the backend lists the player, so it is "Left out" whenever the
					player is in no such ranking: the main switch is off, City and region is private for an
					area ranking, or the player is 13 to 17. The switch keeps the saved setting.
				-->
				{const listed = $derived(saved && !inheritsOff && !areaNeedsPlace && !nameLocked)}
				{const locked = $derived(lockedOff(row.key, saved, nameLocked))}
				<li tabindex="-1" class="flex items-center justify-between gap-4 py-3">
					<Field class="gap-0.5">
						<FieldLabel for="privacy-{row.key}" class="font-semibold">{row.label}</FieldLabel>
						<FieldDescription id="privacy-{row.key}-state">
							{listed ? 'Listed' : 'Left out'}
						</FieldDescription>
						<FieldDescription id="privacy-{row.key}-note">
							{#if inheritsOff}
								Off while you appear in no rankings.
							{:else if areaNeedsPlace && nameLocked}
								<!-- City and region is locked off until 18, so don't point at it. -->
								{CITY_REGION_FROM_18}
							{:else if areaNeedsPlace}
								Turn on City and region above to appear in these.
							{:else}
								{withCommunity(row.note, row.community, nameLocked)}
							{/if}
						</FieldDescription>
						{#if row.key === 'ranking' && nameLocked}
							<FieldDescription id="privacy-ranking-minor">
								You can appear in rankings from age 18.
							</FieldDescription>
						{/if}
					</Field>
					<Switch
						id="privacy-{row.key}"
						checked={saved}
						disabled={inheritsOff || locked}
						aria-describedby={row.key === 'ranking' && nameLocked
							? 'privacy-ranking-state privacy-ranking-note privacy-ranking-minor'
							: `privacy-${row.key}-state privacy-${row.key}-note`}
						onCheckedChange={(on) => onchange(row.key, on ? 'signed_in' : 'private')}
					/>
				</li>
			{/each}
		</ul>
	</Section>
</div>
