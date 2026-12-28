import { normalizeCode } from '../../domain/codes';
import type { components } from '../../api/generated/open';
import { PLAYERS, type PlayerKey } from '../fixtures';
import { openHttp as http } from '../http';
import { notFound, unauthorized, validationError } from '../responses';
import type { MockPlayer, MockStore } from '../store';

type Schemas = components['schemas'];
type RatingFormat = Schemas['RatingFormat'];
type PeakRatingOut = Schemas['PeakRatingOut'];

const SPEC_VERSION = '1.0.0rc1';

/** The replay behind every high, and the window that ends on its day. Fixed, as the highs are. */
const REPLAY: Schemas['ReplayProvenanceOut'] = {
	as_of: '2026-11-18',
	config_fingerprint: 'made-up-fingerprint',
	config_version: '1.0.0',
	engine_version: '1.0.0',
	params_version: null,
	spec_version: SPEC_VERSION
};
const WINDOW = { window_days: 365, window_start: '2025-11-18' };

/** `RELIABLE_FROM` in the backend: a match that left less sets no high. */
const MINIMUM_RELIABILITY = 60;

type High = { rating: number; reliability: number; playedOn: string; opponent?: PlayerKey };
type Highs = { window: High; lifetime: High };

const high = (
	rating: number,
	reliability: number,
	playedOn: string,
	opponent?: PlayerKey
): High => ({ rating, reliability, playedOn, opponent });

const BEAS_ONE = high(3.12, 74, '2026-09-20', 'nell');

/**
 * Made-up highs. Tamsin has none in Singles or women's doubles, where she never reached the
 * minimum. A player left out has none at all, also with a rating, as before the first replay. A
 * Singles high names the opponent, whose account decides who sees its date.
 */
const HIGHS: Partial<Record<PlayerKey, Partial<Record<RatingFormat, Highs>>>> = {
	tamsin: {
		doubles: { window: high(3.46, 64, '2026-10-04'), lifetime: high(3.58, 71, '2025-06-14') },
		mixed_doubles: { window: high(3.49, 63, '2026-10-04'), lifetime: high(3.61, 70, '2025-06-14') }
	},
	oren: {
		singles: {
			window: high(3.71, 78, '2026-08-22', 'nell'),
			lifetime: high(3.84, 73, '2025-05-11', 'nell')
		},
		doubles: { window: high(3.88, 86, '2026-07-19'), lifetime: high(3.95, 82, '2025-04-06') },
		doubles_men: { window: high(3.92, 88, '2026-07-19'), lifetime: high(3.99, 84, '2025-04-06') }
	},
	bea: { singles: { window: BEAS_ONE, lifetime: BEAS_ONE } }
};

/**
 * `GET players/{code}/peak-ratings`, after `get_player_peak_ratings` in the backend (backend#417,
 * backend#868, ADR 0079): the highest rating in the window and the lifetime high of any listed
 * player. The values are the same for every viewer. The player gets every date. Anyone else, the
 * preview (`view_as`) included, gets one only on Singles, while the opponent's account is active,
 * and the doubles categories only while the gender division is shown to them. Placed after the OPEN
 * handlers, so their gates run first.
 */
export function createHighestRatingHandlers(store: MockStore) {
	function peaksFor(player: MockPlayer, viewer: string): Schemas['PlayerPeakRatingsOut']['peaks'] {
		const own = player.accountEmail === viewer;
		const categories = store.showsCategories(player, viewer);
		const key = PLAYERS.find((one) => one.code === player.code)?.key;
		const listed = (one?: PlayerKey) => {
			const opponent = store.playerByCode(PLAYERS.find(({ key }) => key === one)?.code ?? '');
			return opponent !== undefined && store.isListed(opponent);
		};
		const peaks: Schemas['PlayerPeakRatingsOut']['peaks'] = {};
		for (const [format, highs] of Object.entries((key && HIGHS[key]) || {})) {
			const official = format === 'singles' || format === 'doubles';
			if (!official && !categories) continue;
			const out = ({ rating, reliability, playedOn, opponent }: High): PeakRatingOut => ({
				rating,
				reliability,
				reached_on: own || (format === 'singles' && listed(opponent)) ? playedOn : null,
				official,
				spec_version: SPEC_VERSION,
				demonstration: true
			});
			peaks[format] = {
				window_peak: out(highs.window),
				lifetime_high: out(highs.lifetime)
			};
		}
		return peaks;
	}

	return [
		http.get('/api/v1/players/{code}/peak-ratings', ({ request, params, response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			const code = normalizeCode(params.code, 'player');
			if (!code.ok) return response.untyped(notFound());
			const viewAs = new URL(request.url).searchParams.get('view_as');
			const viewer = store.readViewer(account.email, code.value, viewAs);
			if (!viewer.ok) return response.untyped(validationError(viewer.issues));
			const player = store.playerByCode(code.value);
			if (!player || !store.isListed(player)) return response.untyped(notFound());
			const peaks = peaksFor(player, viewer.email);
			return response(200).json(
				{
					code: player.code,
					...WINDOW,
					minimum_reliability: MINIMUM_RELIABILITY,
					replay: Object.keys(peaks).length > 0 ? REPLAY : null,
					peaks,
					demonstration: true
				},
				{ headers: { 'Cache-Control': 'no-store' } }
			);
		})
	];
}
