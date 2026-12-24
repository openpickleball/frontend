import type { components } from '../../api/generated/open';
import { openHttp as http } from '../http';
import { unauthorized } from '../responses';
import type { MockStore } from '../store';
import { countedMatches, shown, summaryMatch } from './insights-summary';

type Schemas = components['schemas'];
type Kind = Schemas['MilestoneKind'];

/** `MILESTONES_MINIMUM` in `apps/insights/milestones.py`: the first match is a milestone. */
const MINIMUM = 1;
/** `MILESTONE_STEPS`, with the kinds in the order ties are listed. */
const STEPS: readonly (readonly [Kind, readonly number[]])[] = [
	['matches', [1, 10, 50, 100]],
	['win_streak', [3, 5, 10]],
	['partners', [5, 10, 25]],
	['opponents', [10, 25, 50]]
];

/** `milestones`: what the player reached, newest first, and the next one of each kind, closest first. */
function milestones(store: MockStore, code: string | undefined): Schemas['MilestonesOut'] {
	const matches = countedMatches(store, code);
	const answer = shown(matches.length, MINIMUM);
	if (matches.length === 0) return { ...answer, reached: [], upcoming: [] };

	const counts: Record<Kind, number> = { matches: 0, win_streak: 0, partners: 0, opponents: 0 };
	const partners = new Set<string>();
	const opponents = new Set<string>();
	const left = new Map(STEPS.map(([kind, steps]) => [kind, [...steps]]));
	const byMatch = matches.map((side) => {
		// Hidden players count too: the answer names nobody.
		for (const player of side.own) if (player !== code) partners.add(player);
		for (const player of side.others) opponents.add(player);
		const won = summaryMatch(side).result === 'win';
		counts.matches += 1;
		counts.win_streak = won ? counts.win_streak + 1 : 0;
		counts.partners = partners.size;
		counts.opponents = opponents.size;
		// A step is taken off once reached, so a later run doesn't reach it again.
		return [...left].flatMap(([kind, steps]) =>
			steps
				.splice(0, steps.filter((step) => step <= counts[kind]).length)
				.map((target) => ({ kind, target, reached_on: side.match.playedOn }))
		);
	});

	const upcoming = [...left]
		.flatMap(([kind, [target]]) =>
			target === undefined
				? []
				: [{ kind, target, count: counts[kind], needed: target - counts[kind] }]
		)
		.sort((a, b) => a.needed - b.needed);

	return { ...answer, reached: byMatch.reverse().flat(), upcoming };
}

/**
 * `GET me/insights/milestones`, after `get_my_milestones` in the backend (backend#785): the steps
 * the signed-in account's player reached in the matches that count, singles and doubles together,
 * and the next one of each kind. Nothing is stored, so one goes away with the match it rested on.
 * Placed after the OPEN handlers, so their gates run first.
 */
export function createMilestonesHandlers(store: MockStore) {
	return [
		http.get('/api/v1/me/insights/milestones', ({ response }) => {
			const account = store.currentAccount();
			if (!account) return response.untyped(unauthorized());
			return response(200).json(milestones(store, store.playerOfAccount(account.email)?.code), {
				headers: { 'Cache-Control': 'no-store' }
			});
		})
	];
}
