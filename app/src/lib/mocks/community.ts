import type { components } from '../api/generated/open';

type Schemas = components['schemas'];
type Chart = Schemas['CommunityChartOut'];

/** A group's name and its rounded count: a number is `at_least`, null is "fewer than 10". */
type Row = readonly [string, number | null];

const chart = (name: Chart['chart'], rows: readonly Row[]): Chart => ({
	chart: name,
	status: 'published',
	released_on: '2026-12-21',
	methods_version: '1',
	demonstration: false,
	progress: null,
	groups: rows.map(([group, atLeast]) => ({
		name: group,
		count: { at_least: atLeast, fewer_than: atLeast === null ? 10 : null }
	}))
});

/**
 * The community charts, as `get_community_insights` sends them (backend#722, its
 * `apps/insights/community.py`). The counts are made up.
 */
export const COMMUNITY_INSIGHTS: Schemas['CommunityInsightsOut'] = {
	charts: [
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
