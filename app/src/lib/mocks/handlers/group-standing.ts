import type { components } from '../../api/generated/open';
import { COMMUNITY_INSIGHTS } from '../community';
import { openHttp as http } from '../http';
import { ageOn } from '../player-rules';
import { unauthorized, validationError } from '../responses';
import type { MockPlayer, MockStore } from '../store';
import { formatParam } from './insights-summary';

type Schemas = components['schemas'];
type GroupStanding = Schemas['GroupStandingOut'];
type Format = Schemas['OfficialRatingFormat'];

/** `_LARGE_ENOUGH`: the size ranges that start at 50 players or more. */
const LARGE_ENOUGH: ReadonlySet<Schemas['SizeRange'] | null> = new Set([
	'50 to 99',
	'100 to 249',
	'250 to 499',
	'500 to 999',
	'1,000 or more'
]);

/** One detail of the player, with what its chart asks about it. */
type Detail = {
	chart: 'ratings_by_age' | 'ratings_by_division';
	setting: 'age_group_visibility' | 'gender_division_visibility';
	oldEnough: boolean;
	isOwn: (group: string) => boolean;
};

const no = (reason: Schemas['NoStanding']): GroupStanding => ({
	standing: null,
	group: null,
	released_on: null,
	reason
});

/** `_band_of`: whether the band ("30 to 39", "60 and over") holds the age. */
function holds(band: string, age: number | null): boolean {
	const ends = /^(\d+) (?:to (\d+)|and over)$/.exec(band);
	if (age === null || !ends) return false;
	return Number(ends[1]) <= age && (ends[2] === undefined || age <= Number(ends[2]));
}

/** `_compared`, on whole numbers, because 3.8 + 0.05 in floats is not 3.85. */
function compared(rating: number, median: number, high: number): Schemas['Standing'] {
	const units = (value: number) => Math.round(value * 1e6);
	const margin = units(0.05);
	if (units(rating) >= units(high) + margin) return 'top_25';
	return units(rating) >= units(median) + margin ? 'top_50' : 'middle_or_below';
}

/** `_details`: the player's age on January 1 of the chart's year, and their division. */
function details(player: MockPlayer, releaseYear: number, now: Date): [Detail, Detail] {
	const { birthYear: year, birthMonth: month } = player;
	const known = year !== null && month !== null;
	const adult = !known || ageOn(year, month, now) >= 18;
	// Noon, because `ageOn` counts days at UTC-12.
	const age = known ? ageOn(year, month, new Date(Date.UTC(releaseYear, 0, 1, 12))) : null;
	return [
		{
			chart: 'ratings_by_age',
			setting: 'age_group_visibility',
			oldEnough: adult && (age === null || age >= 18),
			isOwn: (group) => holds(group, age)
		},
		{
			chart: 'ratings_by_division',
			setting: 'gender_division_visibility',
			oldEnough: adult,
			isOwn: (group) => group === player.genderDivision
		}
	];
}

/**
 * `group_standings`: the player's rating next to the community charts' numbers, with the reasons in
 * the backend's order. The mocks have no engine version, so nothing here is `unavailable` for
 * another version.
 */
function groupStandings(
	store: MockStore,
	player: MockPlayer | undefined,
	format: Format
): Schemas['GroupStandingsOut'] {
	const answer = (age: GroupStanding, division: GroupStanding) => ({
		rating_format: format,
		age,
		division,
		demonstration: true as const
	});
	if (!player) return answer(no('not_established'), no('not_established'));
	const rating = store.state.ratings[player.code]?.[format];
	const charts = COMMUNITY_INSIGHTS.charts.filter((chart) => chart.rating_format === format);

	const found = ({ chart: name, setting, oldEnough, isOwn }: Detail): GroupStanding => {
		if (!oldEnough) return no('under_18');
		if (player.privacy.ranking_visibility !== 'signed_in') return no('not_in_rankings');
		if (player.privacy[setting] !== 'signed_in') return no('detail_hidden');
		if (!rating?.established) return no('not_established');
		if (rating.provisional) return no('provisional');
		const chart = charts.find((one) => one.chart === name);
		if (!chart) return no('unavailable');
		if (chart.status === 'sparse') return no('not_enough_players');
		const group = chart.groups.find((one) => isOwn(one.name));
		if (!group || group.median === null || group.middle_high === null) return no('unavailable');
		if (!LARGE_ENOUGH.has(group.size)) return no('not_enough_players');
		// `percentile_population` counts no player whose birth date was removed.
		if (player.birthYear === null) return no('unavailable');
		return {
			standing: compared(rating.rating, group.median, group.middle_high),
			group: group.name,
			released_on: chart.released_on,
			reason: null
		};
	};

	const released = charts.find((chart) => chart.chart === 'ratings_by_age')?.released_on;
	const now = new Date();
	const [age, division] = details(
		player,
		released ? Number(released.slice(0, 4)) : now.getUTCFullYear(),
		now
	);
	return answer(found(age), found(division));
}

/**
 * `GET me/insights/group-standing`, after `get_my_group_standing` in the backend (backend#893, ADR
 * 0168): where the signed-in account's rating stands in its age group and in its division. An
 * account with no player has no settled rating. Placed after the OPEN handlers, so their gates run
 * first.
 */
export function createGroupStandingHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/group-standing', ({ request, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const format = formatParam(new URL(request.url).searchParams, 'rating_format');
			if (typeof format === 'object') return response.untyped(validationError([format]));
			return response(200).json(
				groupStandings(store, store.playerOfAccount(account.email), format),
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
