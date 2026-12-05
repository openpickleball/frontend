<script lang="ts">
	import { Button } from '#lib/ui/button/index.js';
	import { FieldLegend, FieldSet, TextField } from '#lib/ui/field/index.js';
	import {
		EVERYWHERE,
		RANKING_AREA_MAX_LENGTH,
		areaQuery,
		hasArea,
		type RankingArea
	} from './rankings.js';

	/**
	 * Where to rank: a region, and optionally a city in it, as plain text. The backend matches
	 * both as text, ignoring case and spaces at each end. Empty is everywhere. The form never fills
	 * or guesses an area: it only sends what the player typed, when they choose Show.
	 */
	let {
		area,
		onshow
	}: {
		/** The area the list shows now. The fields open on it. */
		area: RankingArea;
		/** Called with the trimmed area to show, `EVERYWHERE` for none. */
		onshow: (area: RankingArea) => void;
	} = $props();

	const uid = $props.id();
	const regionId = `${uid}-region`;
	const cityId = `${uid}-city`;

	// The fields follow the area shown, such as after Back or the nav link, and hold what the
	// player types until the area changes.
	let region = $derived(area.region);
	let city = $derived(area.city);
	let cityError = $state('');

	function focusRegion() {
		document.getElementById(regionId)?.focus();
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		// The backend needs the region of a city, so a city alone is never sent.
		if (city.trim() && !region.trim()) {
			cityError = 'Enter the region this city is in.';
			focusRegion();
			return;
		}
		cityError = '';
		onshow(areaQuery({ region, city }));
	}

	function everywhere() {
		region = '';
		city = '';
		cityError = '';
		onshow(EVERYWHERE);
		// The button goes away with the area, so put focus where the player can type a new one.
		focusRegion();
	}
</script>

<form class="mt-8 max-w-md" onsubmit={submit} novalidate>
	<FieldSet>
		<FieldLegend variant="label">Area</FieldLegend>
		<div class="grid gap-4">
			<TextField
				id={regionId}
				label="Region"
				bind:value={() => region, (value) => (region = value)}
				maxlength={RANKING_AREA_MAX_LENGTH}
				autocomplete="off"
				autocapitalize="words"
				spellcheck="false"
			/>
			<TextField
				id={cityId}
				label="City"
				bind:value={() => city, (value) => (city = value)}
				error={cityError}
				maxlength={RANKING_AREA_MAX_LENGTH}
				autocomplete="off"
				autocapitalize="words"
				spellcheck="false"
			/>
		</div>
	</FieldSet>
	<div class="mt-4 flex flex-wrap gap-3">
		<Button type="submit">Show</Button>
		{#if hasArea(area)}
			<Button variant="outline" onclick={everywhere}>Show everywhere</Button>
		{/if}
	</div>
</form>
