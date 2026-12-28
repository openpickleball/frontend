<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { SectionLink } from '#lib/ui/section/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { CommunityLink } from '#lib/features/community/index.js';
	import {
		HowYouPlay,
		InsightsSummaryView,
		ActivityCalendar,
		ActivityView,
		FrequentOpponents,
		FrequentOpponentsView,
		GroupStandingView,
		HighestRating,
		Highlights,
		HighlightsView,
		MatchMap,
		MatchMapView,
		Milestones,
		MilestonesView,
		MonthRecapLink,
		MonthRecapOffer,
		OwnInsightView,
		PartnerStatsView,
		PerformanceView,
		PlayerDetail,
		PlayerProfile,
		PlayerRatingHistory,
		PlayerStatsView,
		RatingHistorySeries,
		RecapOffer,
		ResultsAgainstRating,
		SeasonRecapLink,
		canShareCard,
		combineSections,
		fetchPartnerStats,
		fetchPeakRatings,
		fetchPlayerStats,
		fetchRatingHistory,
		myCode,
		pageOwner,
		parseRange,
		playerTrail,
		recapMonths,
		recapYears,
		withRange,
		type ChartRange
	} from '#lib/features/players/index.js';
	import { ChanceLink, chanceAvailable } from '#lib/features/match-chance/index.js';
	import { addressPick } from './address-pick.svelte.js';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();

	// A navigation that only changes the picked format hands the page a new `params` object. The
	// profile loads again when the code it is given changes, so give it a value that only changes
	// with the code itself.
	const code = $derived(params.code);

	// Whose page it is, and whether it is the preview of what other players see (`?preview=1`,
	// frontend#467). It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });

	// The rating history, the highest rating, the stats and the partners, each loaded with the
	// profile and waited for, so the page never shows one and then a 404 takes it away. The partners
	// feed the "Partner stats" link. PlayerProfile loads the stats and the partners itself, so they
	// are not in `section`.
	const series = new RatingHistorySeries((code, offset, limit) =>
		fetchRatingHistory(code, offset, { limit, viewAs: owner.viewAs })
	);
	// Any player's (frontend#365), and `viewAs` keeps your own dates out of the preview.
	const highest = new OwnInsightView((code) => fetchPeakRatings(code, { viewAs: owner.viewAs }));
	// Whose page it is comes from a read of its own, and "Where you stand" shows first on yours only.
	// So the page waits for the first answer or failure, or it would push everything down.
	let settleOwner = () => {};
	const ownerSettled = new Promise<void>((resolve) => (settleOwner = resolve));
	$effect(() => {
		if (owner.status !== 'loading') settleOwner();
	});
	const section = combineSections(series, highest, {
		load: () => ownerSettled,
		cancel: () => {}
	});
	// Your own answer has dates that others never get, so another account on the open page reads its
	// own, and with nobody signed in it goes. PlayerProfile reads it as the page opens, and again by
	// itself in the preview.
	const account = () => (session.isSignedIn ? session.email : null);
	let readFor = untrack(account);
	$effect(() => {
		const now = account();
		untrack(() => {
			if (now === readFor) return;
			readFor = now;
			if (!data.preview) void highest.load(now === null ? null : code);
		});
	});
	const stats = new PlayerStatsView((code) => fetchPlayerStats(code, { viewAs: owner.viewAs }));
	const partners = new PartnerStatsView((code) =>
		fetchPartnerStats(code, { viewAs: owner.viewAs })
	);
	// When you play (frontend#790), on your own view only: the backend answers with the signed-in
	// player's days, whoever's page asks. It loads apart from the profile, which can start before
	// the app knows whose page it is.
	const activity = new ActivityView();
	const player = $derived(owner.yours ? owner.viewer : null);
	$effect(() => {
		const mine = player;
		untrack(() => void activity.load(mine));
		return () => activity.cancel();
	});
	// The chart's time range (frontend#566), kept in the address after the format. It follows the
	// address after any navigation (a reload, Back, Forward). A pick on the page changes the
	// address to match, so this only moves the range when a navigation brings another one.
	let range = $state<ChartRange>(parseRange(untrack(() => data.range)));
	$effect(() => {
		const wanted = parseRange(data.range);
		untrack(() => (range = wanted));
	});
	// One picker for everything below it: Singles or Doubles, kept in the address (frontend#408).
	// The range rides in the same query, so one replace writes both and a format pick keeps it.
	const pick = addressPick(
		() => resolve(ROUTES.playerInsights, { code }),
		() => data.format,
		(query) => owner.query(withRange(query, range))
	);

	// How you play (frontend#788, #789), in the picked format and on your own view only: the backend
	// answers with the signed-in player's matches, whoever's page asks. It loads apart from the
	// profile, which can start before the app knows whose page it is.
	const insights = new InsightsSummaryView();
	const you = $derived(owner.yours ? owner.viewer : null);
	$effect(() => {
		const [mine, format] = [you, pick.group];
		untrack(() => void insights.load(mine, format));
		return () => insights.cancel();
	});

	// Results against your rating (frontend#798), in the picked format and on your own view only: the
	// backend answers for your own code and no other. It loads apart from the profile too.
	const performance = new PerformanceView();
	$effect(() => {
		const [mine, format] = [you, pick.group];
		untrack(() => void performance.load(mine, format));
		return () => performance.cancel();
	});

	// Your upsets, best wins and results by opponent strength (frontend#799), in the picked format and
	// on your own view only: the backend answers with the signed-in player's, whoever's page asks.
	const highlights = new HighlightsView();
	$effect(() => {
		const [mine, format] = [you, pick.group];
		untrack(() => void highlights.load(mine, format));
		return () => highlights.cancel();
	});

	// Your match map (frontend#920), in the picked format and on your own view only, for the same
	// reason. Its line comes from `series`, which the page has already.
	const map = new MatchMapView();
	$effect(() => {
		const [mine, format] = [you, pick.group];
		untrack(() => void map.load(mine, format));
		return () => map.cancel();
	});

	// Your age group and division in Where you stand (frontend#1001), in the picked format and on your
	// own view only, for the same reason.
	const standing = new GroupStandingView();
	$effect(() => {
		const [mine, format] = [you, pick.group];
		untrack(() => void standing.load(mine, format));
		return () => standing.cancel();
	});

	// The share cards (frontend#805) are offered from 18, like the rating's card on Home.
	const sharer = $derived(
		canShareCard(myCode.birthYear, myCode.birthMonth) ? { name: myCode.displayName } : undefined
	);

	// Your milestones (frontend#919), on your own view only, for the reason above. Singles and doubles
	// are counted together, so a format pick doesn't load them again.
	const milestones = new MilestonesView();
	$effect(() => {
		const mine = you;
		untrack(() => void milestones.load(mine));
		return () => milestones.cancel();
	});

	// The opponents you met most (frontend#917), on your own view only, for the reason above. Singles
	// and doubles are counted together, so a format pick doesn't load them again.
	const opponents = new FrequentOpponentsView();
	$effect(() => {
		const mine = you;
		untrack(() => void opponents.load(mine));
		return () => opponents.cancel();
	});

	// The season recap to link to (frontend#807), on your own view only, for the reason above: this
	// year's when it is ready, or else last year's. With neither, nothing shows.
	const recap = new RecapOffer();
	const years = recapYears();
	$effect(() => {
		const mine = you;
		untrack(() => void recap.load(mine, years));
		return () => recap.cancel();
	});

	// The month recap to link to (frontend#915), in the same way: this month's, or else last month's.
	const monthRecap = new MonthRecapOffer();
	const [thisMonth, lastMonth] = recapMonths();
	$effect(() => {
		const mine = you;
		untrack(() => void monthRecap.load(mine, [thisMonth, lastMonth]));
		return () => monthRecap.cancel();
	});

	// Whether "Your chance in a match" shows (frontend#804): on your own page only, once the backend
	// says that it answers. Asked as soon as the page is known to be yours, so it seldom moves Stats.
	let chanceOn = $state(false);
	$effect(() => {
		const own = owner.yours ? owner.viewer : null;
		if (own) void chanceAvailable(own).then((answer) => (chanceOn = answer === 'on'));
	});
</script>

<PlayerProfile
	{code}
	{section}
	{pick}
	{stats}
	{partners}
	detail={PlayerDetail}
	standing={owner.yours && standing}
	pageName="Insights"
	loadingDelay={250}
	{owner}
>
	{#snippet trail(profile)}
		<Trail
			items={playerTrail({
				own: owner.yours,
				code,
				name: profile?.displayName ?? null,
				steps: [{ label: 'Insights' }]
			})}
		/>
	{/snippet}
	{#snippet history(profile)}
		<!-- Only your own view links a point to its match. -->
		<PlayerRatingHistory
			{series}
			player={profile.code}
			mine={owner.yours ? owner.viewer : null}
			format={pick.format}
			{range}
			onrange={(picked) => (range = picked)}
		>
			{#snippet aside()}
				<!-- Only when the picked format has a change to list. -->
				{#if series.items.some((change) => change.format === pick.format)}
					<SectionLink
						href={`${resolve(ROUTES.playerInsightsHistory, { code })}${owner.query(pick.query)}`}
					>
						All changes
					</SectionLink>
				{/if}
			{/snippet}
		</PlayerRatingHistory>
		<HighestRating view={highest} format={pick.group} yours={owner.yours} />
		{#if chanceOn && owner.yours && series.items.some((change) => change.format === pick.format)}
			<ChanceLink code={profile.code} query={pick.query} />
		{/if}
	{/snippet}
	{#snippet statsAside()}
		<!-- Partner records are doubles only, and only with a partner to show. -->
		{#if pick.format === 'doubles' && (partners.stats?.partners.length ?? 0) > 0}
			<SectionLink href={`${resolve(ROUTES.playerInsightsPartners, { code })}${owner.query('')}`}>
				Partner stats
			</SectionLink>
		{/if}
	{/snippet}
	{#if owner.yours}<ResultsAgainstRating view={performance} />{/if}
	{#if owner.yours}<Highlights view={highlights} />{/if}
	{#if owner.yours}<MatchMap view={map} {series} />{/if}
	{#if owner.yours}<HowYouPlay view={insights} {stats} {sharer} />{/if}
	{#if owner.yours}<ActivityCalendar view={activity} />{/if}
	{#if owner.yours}<Milestones view={milestones} {sharer} />{/if}
	{#if owner.yours}<FrequentOpponents view={opponents} format={pick.group} />{/if}
	{#if owner.yours && recap.year !== null}
		<SeasonRecapLink {code} year={recap.year} thisYear={years[0]} query={pick.query} />
	{/if}
	{#if owner.yours && monthRecap.found !== null}
		<MonthRecapLink {code} month={monthRecap.found} {thisMonth} query={pick.query} />
	{/if}
	{#if owner.yours}
		<!-- Your own page only, not its preview: community stats are not about the player shown. -->
		<CommunityLink query={pick.query} />
	{/if}
</PlayerProfile>
