<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		FormatPick,
		MONTH_PAGE_NAME,
		MonthRecap,
		MonthRecapView,
		canShareCard,
		monthQuery,
		myCode,
		pageOwner,
		parseRecapMonth,
		recapMonths
	} from '#lib/features/players/index.js';
	import OwnRecapPage from '../own-recap-page.svelte';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });
	// Singles and doubles are counted together, so the format is only kept for the way back.
	const format = $derived(new FormatPick({ format: data.format }).query);

	// The month follows the address after any navigation (a reload, Back, Forward). A pick replaces the
	// address with no new history entry, so this only moves the month when a navigation brings another.
	const months = recapMonths();
	let month = $state(
		parseRecapMonth(
			untrack(() => data.month),
			months
		)
	);
	$effect(() => {
		const wanted = parseRecapMonth(data.month, months);
		untrack(() => (month = wanted));
	});
	function pick(picked: string) {
		month = picked;
		const path = resolve(ROUTES.playerInsightsRecapMonth, { code });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above, then the query is added
		void goto(`${path}${monthQuery(picked, format)}`, { replace: true, reset: false });
	}

	const view = new MonthRecapView();
	const own = $derived(owner.yours ? owner.viewer : null);
	$effect(() => {
		const [mine, wanted] = [own, month];
		untrack(() => void view.load(mine, wanted));
		return () => view.cancel();
	});
	// The share cards are offered from 18, like the rating's card on Home. The recap shows at any age.
	const sharer = $derived(
		canShareCard(myCode.birthYear, myCode.birthMonth) ? { name: myCode.displayName } : undefined
	);
</script>

<OwnRecapPage {code} {owner} pageName={MONTH_PAGE_NAME} {format}>
	<MonthRecap {view} {months} {month} onmonth={pick} {sharer} />
</OwnRecapPage>
