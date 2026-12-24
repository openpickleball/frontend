import type { components } from '../api/generated/open';

type Schemas = components['schemas'];
type Chart = Schemas['CommunityChartOut'];

/** A group's name and its rounded count: a number is `at_least`, null is "fewer than 10". */
type Row = readonly [string, number | null];

/** What a group says only in the charts of ratings by age and by division. */
const NO_RATINGS = { size: null, median: null, middle_low: null, middle_high: null };

type MonthlyChart = 'ratings_by_age' | 'ratings_by_division';

const chart = (
	name: Exclude<Chart['chart'], 'rating_spread' | MonthlyChart>,
	rows: readonly Row[]
): Chart => ({
	chart: name,
	rating_format: null,
	status: 'published',
	released_on: '2026-12-21',
	methods_version: '1',
	demonstration: false,
	note: null,
	progress: null,
	groups: rows.map(([group, atLeast]) => ({
		name: group,
		rating_from: null,
		rating_to: null,
		count: { at_least: atLeast, fewer_than: atLeast === null ? 10 : null },
		...NO_RATINGS
	}))
});

/** A rating band's ends and its rounded count of players, always 10 or more. */
type Band = readonly [number, number, number];

/**
 * A spread of ratings. The backend joins a band with fewer than 10 players with its neighbor, so
 * the bands differ in width. With no bands it is sparse, with the progress it was given.
 */
const spread = (
	format: NonNullable<Chart['rating_format']>,
	bands: readonly Band[],
	progress: Chart['progress'] = null
): Chart => ({
	chart: 'rating_spread',
	rating_format: format,
	status: bands.length === 0 ? 'sparse' : 'published',
	released_on: '2026-12-21',
	methods_version: '1',
	demonstration: true,
	note: null,
	progress,
	groups: bands.map(([from, to, atLeast]) => ({
		name: `${from.toFixed(1)} to ${to.toFixed(1)}`,
		rating_from: from,
		rating_to: to,
		count: { at_least: atLeast, fewer_than: null },
		...NO_RATINGS
	}))
});

/** A group's name, its size, its median, then the ends of its middle half. */
type RatedGroup = readonly [string, Schemas['SizeRange'], number, number, number];

/**
 * Ratings by age or by division, made once a month. With no groups it is sparse, and says nothing
 * about how many players it needs or which group is short.
 */
const ratings = (
	name: MonthlyChart,
	format: NonNullable<Chart['rating_format']>,
	groups: readonly RatedGroup[]
): Chart => ({
	chart: name,
	rating_format: format,
	status: groups.length === 0 ? 'sparse' : 'published',
	released_on: '2026-12-01',
	methods_version: '1',
	demonstration: true,
	note:
		name === 'ratings_by_division' && groups.length > 0
			? 'Players who hide their gender division are left out.'
			: null,
	progress: null,
	groups: groups.map(([group, size, median, low, high]) => ({
		name: group,
		rating_from: null,
		rating_to: null,
		count: null,
		size,
		median,
		middle_low: low,
		middle_high: high
	}))
});

/**
 * The community charts, as `get_community_insights` sends them (backend#723, #733 and #722, its
 * `apps/insights/community.py`). The counts and ratings are made up.
 */
export const COMMUNITY_INSIGHTS: Schemas['CommunityInsightsOut'] = {
	charts: [
		spread('singles', [], { so_far: { at_least: 30, fewer_than: null }, minimum: 50 }),
		spread('doubles', [
			[2.0, 3.0, 40],
			[3.0, 3.5, 120],
			[3.5, 4.0, 80],
			[4.0, 4.5, 30],
			[4.5, 8.0, 10]
		]),
		ratings('ratings_by_age', 'singles', []),
		ratings('ratings_by_age', 'doubles', [
			['18 to 29', '20 to 49', 3.5, 3.0, 4.1],
			['30 to 39', '50 to 99', 3.6, 3.1, 4.2],
			['40 to 49', '50 to 99', 3.5, 3.0, 4.0],
			['50 to 59', '50 to 99', 3.3, 2.9, 3.8],
			// 60 to 69 and 70 and over, joined.
			['60 and over', '20 to 49', 3.1, 2.7, 3.5]
		]),
		ratings('ratings_by_division', 'singles', []),
		ratings('ratings_by_division', 'doubles', [
			['mens', '100 to 249', 3.6, 3.1, 4.1],
			['womens', '100 to 249', 3.3, 2.9, 3.8]
		]),
		chart('matches_by_month', [
			['2026-01', null],
			['2026-02', null],
			['2026-03', 10],
			['2026-04', 20],
			['2026-05', 20],
			['2026-06', 40],
			['2026-07', 60],
			['2026-08', 50],
			['2026-09', 80],
			['2026-10', 120],
			['2026-11', 110],
			['2026-12', 40]
		]),
		chart('matches_by_weekday', [
			['monday', 60],
			['tuesday', 80],
			['wednesday', 90],
			['thursday', 70],
			['friday', 50],
			['saturday', 130],
			['sunday', 100]
		]),
		chart('matches_by_format', [
			['singles', 90],
			['doubles', 490]
		])
	]
};
