<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		FormatPick,
		RECAP_PAGE_NAME,
		SeasonRecap,
		SeasonRecapView,
		canShareCard,
		monthQuery,
		myCode,
		pageOwner,
		parseRecapYear,
		recapMonths,
		recapQuery,
		recapYears
	} from '#lib/features/players/index.js';
	import OwnRecapPage from './own-recap-page.svelte';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });
	// The recap counts singles and doubles together, so there is no picker: the format in the address
	// is only kept for the way back to Insights.
	const format = $derived(new FormatPick({ format: data.format }).query);

	// The year follows the address after any navigation (a reload, Back, Forward). A pick replaces the
	// address with no new history entry, so this only moves the year when a navigation brings another.
	const years = recapYears();
	let year = $state(
		parseRecapYear(
			untrack(() => data.year),
			years
		)
	);
	$effect(() => {
		const wanted = parseRecapYear(data.year, years);
		untrack(() => (year = wanted));
	});
	function pick(picked: number) {
		year = picked;
		const path = resolve(ROUTES.playerInsightsRecap, { code });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above, then the query is added
		void goto(`${path}${recapQuery(picked, format)}`, { replace: true, reset: false });
	}
	// The year's months (frontend#915): this month, or December of last year.
	const months = $derived(
		`${resolve(ROUTES.playerInsightsRecapMonth, { code })}${monthQuery(
			recapMonths().find((month) => month.startsWith(String(year))) ?? '',
			format
		)}`
	);

	const view = new SeasonRecapView();
	const own = $derived(owner.yours ? owner.viewer : null);
	$effect(() => {
		const [mine, wanted] = [own, year];
		untrack(() => void view.load(mine, wanted));
		return () => view.cancel();
	});
	// The share cards are offered from 18, like the rating's card on Home. The recap shows at any age.
	const sharer = $derived(
		canShareCard(myCode.birthYear, myCode.birthMonth) ? { name: myCode.displayName } : undefined
	);
</script>

<OwnRecapPage {code} {owner} pageName={RECAP_PAGE_NAME} {format}>
	<SeasonRecap {view} {years} {year} onyear={pick} monthsHref={months} {sharer} />
</OwnRecapPage>
