import type { components } from '../api/generated/open';
import { normalizeCode } from '../domain/codes';
import { earliestPlayedOn, validateMatch, type Issue } from '../domain/scores';
import type { MockEvent } from './events';
import type { FieldIssue, MockMatch, MockPlayer, MockState } from './store';

type MatchCreateIn = components['schemas']['MatchCreateIn'];

/**
 * The match rules the mock shares between a player's matches, an Event's matches and the CSV
 * results upload (backend `apps/matches/services.py` and `workflow.py`): the score checks, the
 * duplicate check, a correction's chain and the voiding of the old version. They take the shared
 * store, and import only types from `store.ts`, as `events.ts` and `organizers.ts` do.
 */

/** What these rules read from the store: its state and the player lookups. */
export type MatchRulesStore = {
	readonly state: MockState;
	playerByCode(code: string): MockPlayer | undefined;
	playerOfAccount(email: string): MockPlayer | undefined;
};

export const normalizePlayer = (raw: string): string | null => {
	const result = normalizeCode(raw, 'player');
	return result.ok ? result.value : null;
};

/** `_resolve_teams`: an issue for each code that belongs to no player, or to none it `allows`. */
export function unknownPlayers(
	store: MatchRulesStore,
	body: Pick<MatchCreateIn, 'team_a' | 'team_b'>,
	allows: (code: string) => boolean = () => true
): FieldIssue[] {
	return (['team_a', 'team_b'] as const).flatMap((team) =>
		body[team].flatMap((raw, index) => {
			const code = normalizePlayer(raw);
			if (code !== null && store.playerByCode(code) && allows(code)) return [];
			return [
				{
					field: `body.${team}.${index}`,
					code: 'unknown_player',
					message: 'No player has this OPEN Code.'
				}
			];
		})
	);
}

/**
 * The score rules on a body, with what it leaves out taken from `old`, then the Event's dates:
 * a day outside them is an issue of its own unless the date has one already. `earliest` is the
 * oldest date played allowed, or undefined for a date that is not checked for its age.
 */
export function checkMatch(
	body: MatchCreateIn,
	earliest: string | undefined,
	old?: MockMatch,
	event?: MockEvent
) {
	const checked = validateMatch(
		{
			format: body.format,
			playedOn: body.played_on,
			teamA: body.team_a,
			teamB: body.team_b,
			games: body.games.map((g) => ({ teamA: g.team_a, teamB: g.team_b })),
			bestOf: body.best_of,
			gameTarget: body.game_target ?? old?.gameTarget,
			scoringType: body.scoring_type ?? old?.scoringType,
			winBy: body.win_by ?? old?.winBy,
			// Null removes the cap. Left out keeps it.
			scoreCap: body.score_cap === undefined ? old?.scoreCap : body.score_cap
		},
		new Date(),
		earliest
	);
	const issues = checked.ok ? [] : checked.error.map(inBody);
	const outside = event && (body.played_on < event.startDate || body.played_on > event.endDate);
	if (outside && !issues.some((issue) => issue.field === 'body.played_on')) {
		issues.push({
			field: 'body.played_on',
			code: 'outside_event_dates',
			message: "The date played must fall within the event's dates."
		});
	}
	if (!checked.ok || issues.length > 0) return { ok: false as const, issues };
	const valid = checked.value;
	return {
		ok: true as const,
		fields: {
			format: valid.format,
			playedOn: valid.playedOn,
			bestOf: valid.bestOf,
			scoringType: valid.scoringType,
			gameTarget: valid.gameTarget,
			winBy: valid.winBy,
			scoreCap: valid.scoreCap,
			teamA: valid.teamA.map((c) => normalizePlayer(c) as string),
			teamB: valid.teamB.map((c) => normalizePlayer(c) as string),
			games: valid.games.map((g) => ({ a: g.teamA, b: g.teamB }))
		} satisfies Partial<MockMatch>
	};
}

/**
 * `_earliest_correction_date`: a correction may always keep the match's date. A new date must
 * have been in time when the first match of its chain was recorded.
 */
export function earliestCorrection(
	store: MatchRulesStore,
	old: MockMatch,
	playedOn: string
): string | undefined {
	if (playedOn === old.playedOn) return undefined;
	let first = old;
	while (first.corrects) {
		const before = store.state.matches.find((m) => m.code === first.corrects);
		if (!before) break;
		first = before;
	}
	return earliestPlayedOn(new Date(first.createdAt));
}

export type CheckedFields = Extract<ReturnType<typeof checkMatch>, { ok: true }>['fields'];

/** The match, in any status but voided, that `fields` repeats exactly. */
export function repeatedMatch(
	store: MatchRulesStore,
	fields: CheckedFields,
	except?: MockMatch
): MockMatch | undefined {
	return store.state.matches.find(
		(m) => m !== except && m.status !== 'voided' && repeats(m, fields)
	);
}

/** Same teams, date and scores. */
export const repeats = (match: MockMatch, fields: CheckedFields): boolean =>
	fingerprint(match.teamA, match.teamB, match.playedOn, match.games) ===
	fingerprint(fields.teamA, fields.teamB, fields.playedOn, fields.games);

/** The matches that are not voided with the same two teams and date, oldest first. */
export function sameDayMatches(store: MatchRulesStore, fields: CheckedFields): MockMatch[] {
	const lineup = (m: Pick<MockMatch, 'teamA' | 'teamB' | 'playedOn'>) =>
		fingerprint(m.teamA, m.teamB, m.playedOn, []);
	return store.state.matches
		.filter((m) => m.status !== 'voided' && lineup(m) === lineup(fields))
		.sort((a, b) => a.seq - b.seq);
}

export const nextSeq = (store: MatchRulesStore): number =>
	Math.max(0, ...store.state.matches.map((m) => m.seq)) + 1;

/** The old match's side of a correction: voided, and its dispute settled if it had one. */
export function voidStored(old: MockMatch): void {
	if (old.status === 'disputed') old.settledDispute = true;
	old.status = 'voided';
	endDisputedPeriod(old);
	delete old.hold;
}

/** Every version of the match: the ones it corrects, and the ones that correct it. */
export function versionsOf(store: MatchRulesStore, match: MockMatch): MockMatch[] {
	const versions = new Set<MockMatch>([match]);
	for (let grew = true; grew;) {
		grew = false;
		for (const m of store.state.matches) {
			if (versions.has(m)) continue;
			const linked = [...versions].some((v) => v.corrects === m.code || m.corrects === v.code);
			if (linked) {
				versions.add(m);
				grew = true;
			}
		}
	}
	return [...versions];
}

export const playsInVersions = (
	store: MatchRulesStore,
	email: string,
	match: MockMatch
): boolean => {
	const own = store.playerOfAccount(email);
	return (
		own !== undefined &&
		versionsOf(store, match).some((v) => [...v.teamA, ...v.teamB].includes(own.code))
	);
};

/** The match is no longer disputed, so nothing of the disputed period is kept. */
export function endDisputedPeriod(m: MockMatch): void {
	delete m.disputedFrom;
	delete m.disputedSince;
}

/** The same fingerprint idea as `match_fingerprint`: player and team order do not matter. */
export function fingerprint(
	teamA: readonly string[],
	teamB: readonly string[],
	playedOn: string,
	games: readonly { a: number; b: number }[]
): string {
	const first = [...teamA].sort().join(',');
	const second = [...teamB].sort().join(',');
	const swapped = first > second;
	const scores = games.map((g) => (swapped ? `${g.b}-${g.a}` : `${g.a}-${g.b}`)).join(' ');
	return [swapped ? second : first, swapped ? first : second, playedOn, scores].join('|');
}

/** `_in_body`: the issues for a request field are located in the body. */
const BODY_FIELDS = new Set([
	'format',
	'played_on',
	'team_a',
	'team_b',
	'games',
	'best_of',
	'scoring_type',
	'game_target',
	'win_by',
	'score_cap'
]);

function inBody(issue: Issue): FieldIssue {
	const root = issue.field.split('.')[0];
	return BODY_FIELDS.has(root) ? { ...issue, field: `body.${issue.field}` } : issue;
}

/** The history order: newest played date first, then the latest submitted. */
export function newestFirst(a: MockMatch, b: MockMatch): number {
	return a.playedOn === b.playedOn ? b.seq - a.seq : a.playedOn < b.playedOn ? 1 : -1;
}
