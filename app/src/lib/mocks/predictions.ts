import type { components } from '../api/generated/open';

type PredictionResultsOut = components['schemas']['PredictionResultsOut'];
type LivePredictionsOut = components['schemas']['LivePredictionsOut'];

const SMALL_GROUP_MATCHES = 20;
const BASE =
	'https://github.com/openpickleball/evaluation/blob/27c4916f2eaa916f274418b69de5faf6b94db70a';

/** From, to, predicted chance, win rate, the range's low and high end, matches. */
const TABLE: readonly (readonly [number, number, number, number, number, number, number])[] = [
	[0.1, 0.2, 0.146, 0.2, 0, 0.6, 5],
	[0.2, 0.3, 0.265, 0.231, 0.064, 0.407, 26],
	[0.3, 0.4, 0.365, 0.311, 0.163, 0.45, 45],
	[0.4, 0.5, 0.45, 0.45, 0.313, 0.575, 80],
	[0.5, 0.6, 0.555, 0.531, 0.435, 0.656, 64],
	[0.6, 0.7, 0.638, 0.644, 0.529, 0.783, 45],
	[0.7, 0.8, 0.739, 0.8, 0.6, 0.947, 15],
	[0.8, 0.9, 0.857, 1, 1, 1, 3],
	[0.9, 1, 0.935, 1, 1, 1, 2]
];

/** What each chart of OPEN's own matches counts, word for word from the backend. */
const WHICH_MATCHES: readonly string[] = [
	'This covers every singles and doubles match in OPEN that counted toward ratings when it was made.',
	'Each chance is worked out from the matches before that match, never from its own result.',
	'OPEN works out every chance again at each full recalculation, with the engine and settings it uses then. So a chance can differ from what OPEN showed on the day.',
	'It leaves out matches that had not been through a full recalculation when it was made, and matches the engine gives no chance.',
	'New players are included, and their ratings are still uncertain.',
	'OPEN makes this again only after at least 20 more matches, so it can be some weeks old. Newer matches are not in it, and a match that was voided since can still be.'
];

/** From, to, mean chance, win rate, matches rounded down. No rates means fewer than 20 matches. */
type LiveRow = readonly [number, number] | readonly [number, number, number, number, number];

/** A published chart of OPEN's own matches. Its date is older than the other charts on purpose. */
const liveChart = (
	matches: number,
	rows: readonly LiveRow[],
	method: readonly string[]
): LivePredictionsOut => ({
	status: 'published',
	released_on: '2026-12-07',
	methods_version: '1',
	demonstration: true,
	engine_version: '1.0.0',
	parameters_version: 'made-up-settings',
	progress: null,
	matches: { at_least: matches, fewer_than: null },
	method: [...WHICH_MATCHES, ...method],
	groups: rows.map(([from, to, chance = null, rate = null, count = null]) => ({
		chance_from: from,
		chance_to: to,
		predicted_chance: chance,
		win_rate: rate,
		matches:
			count === null
				? { at_least: null, fewer_than: SMALL_GROUP_MATCHES }
				: { at_least: count, fewer_than: null }
	}))
});

/**
 * How the engine's predictions turned out, as `get_prediction_results` sends it (backend#724, its
 * `apps/insights/published_predictions.py`). These are the published numbers and limits, which
 * name nobody and are the same for every account, so the mock sends them as they are. The two charts
 * of OPEN's own matches (backend#735, ADR 0164) have made-up numbers.
 */
export const PREDICTION_RESULTS: PredictionResultsOut = {
	demonstration: true,
	matches_count: 285,
	clubs_count: 1,
	format: 'doubles',
	production_configuration: false,
	limits: [
		'These results cover matches at one club. They may not hold at other clubs.',
		'They cover doubles only. Singles has not been tested.',
		'They cover side-out scoring to 11 only. Rally scoring has not been tested.',
		'The engine settings were tuned for this test. They are not the settings OPEN uses now.',
		'They cover only matches where all four players had at least 5 earlier matches.',
		'The test was not registered in advance, and the ranges are likely too narrow.'
	],
	report_url: `${BASE}/reports/initial-2026-11/technical-report.md#2-calibration`,
	method_url: `${BASE}/writeup.md`,
	small_group_matches: SMALL_GROUP_MATCHES,
	groups: TABLE.map(([from, to, predicted, rate, low, high, matches]) => ({
		chance_from: from,
		chance_to: to,
		predicted_chance: predicted,
		win_rate: rate,
		win_rate_low: low,
		win_rate_high: high,
		matches_count: matches,
		small: matches < SMALL_GROUP_MATCHES
	})),
	live_predictions: liveChart(
		460,
		[
			[0, 0.1],
			[0.1, 0.2, 0.16, 0.2, 20],
			[0.2, 0.3, 0.25, 0.22, 40],
			[0.3, 0.4, 0.35, 0.36, 70],
			[0.4, 0.5, 0.45, 0.45, 100],
			[0.5, 0.6, 0.55, 0.52, 110],
			[0.6, 0.7, 0.65, 0.62, 60],
			[0.7, 0.8, 0.74, 0.78, 40],
			[0.8, 0.9, 0.84, 0.85, 20],
			[0.9, 1]
		],
		['Each match counts once, for one team that is picked without looking at the result.']
	),
	upset_rate: liveChart(
		450,
		[
			[0, 0.1],
			[0.1, 0.2, 0.16, 0.18, 40],
			[0.2, 0.3, 0.26, 0.22, 80],
			[0.3, 0.4, 0.35, 0.37, 130],
			[0.4, 0.5, 0.45, 0.46, 200]
		],
		[
			'Each match counts once, for the team with the lower chance. It is an upset when that team wins.',
			'Matches with even chances are left out.'
		]
	)
};
