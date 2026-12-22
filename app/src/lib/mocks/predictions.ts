import type { components } from '../api/generated/open';

type PredictionResultsOut = components['schemas']['PredictionResultsOut'];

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

/**
 * How the engine's predictions turned out, as `get_prediction_results` sends it (backend#724, its
 * `apps/insights/published_predictions.py`). These are the published numbers and limits, which
 * name nobody and are the same for every account, so the mock sends them as they are.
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
	}))
};
