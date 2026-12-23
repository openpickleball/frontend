import { toAppError, type AppError } from '#lib/api/index.js';
import {
	fetchMatchChance,
	type ChancePlayer,
	type ChanceQuestion,
	type MatchChance
} from './services.js';

/** You, and the three players picked with you, by OPEN code. */
export type EvenQuestion = { own: string; others: readonly string[] };

/** One way to split the four: who plays with you, and your team's chance as sent. */
export type Pairing = {
	partner: string;
	opponents: readonly string[];
	/** Null when no estimate came for it. */
	winPercent: number | null;
};

/**
 * What the answers said together. Only `compared` may be ordered: with an answer missing, or
 * ratings that changed between the answers, nobody can say which teams are the most even.
 */
export type EvenTeams =
	| { kind: 'compared'; pairings: Pairing[]; answer: MatchChance }
	| { kind: 'missing'; pairings: Pairing[]; answer: MatchChance; error: AppError | null }
	| { kind: 'changed' }
	| { kind: 'unrated'; answer: MatchChance };

/** The three ways to split four players, one for each player who can be your partner. */
export function splits(others: readonly string[]): { partner: string; opponents: string[] }[] {
	return others.map((partner) => ({
		partner,
		opponents: others.filter((other) => other !== partner)
	}));
}

/** Whether every answer used the same ratings, compared exactly as sent. */
function sameRatings(answers: readonly MatchChance[]): boolean {
	const seen = new Map<string, number | null>();
	for (const { code, rating } of answers.flatMap<ChancePlayer>((answer) => answer.players)) {
		const value = rating?.value ?? null;
		if (seen.has(code) && seen.get(code) !== value) return false;
		seen.set(code, value);
	}
	return true;
}

/**
 * Asks for each way to split, all at once, and never again by itself. Rejects when nothing can be
 * shown: after a 404 (a player who can't be shown looks like an unknown code, so the other answers
 * must not show either), a 503, or when no request was answered.
 */
export async function fetchEvenTeams(
	{ own, others }: EvenQuestion,
	fetch: (question: ChanceQuestion) => Promise<MatchChance> = (question) =>
		fetchMatchChance(question)
): Promise<EvenTeams> {
	const ways = splits(others);
	const settled = await Promise.allSettled(
		ways.map(({ partner, opponents }) =>
			fetch({ format: 'doubles', team: [own, partner], opponents })
		)
	);
	const answers = settled.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : []));
	const errors = settled.flatMap((one) =>
		one.status === 'rejected' ? [toAppError(one.reason)] : []
	);
	const whole =
		errors.find((error) => error.status === 404) ?? errors.find((error) => error.status === 503);
	if (whole) throw whole;
	// A 429 says how long to wait, so it goes before the others.
	const error = errors.find((one) => one.kind === 'throttled') ?? errors[0] ?? null;
	const answer = answers[0];
	if (!answer) throw error;

	if (!sameRatings(answers)) return { kind: 'changed' };
	if (answer.unrated.length > 0) return { kind: 'unrated', answer };
	const pairings = ways.map((way, index) => {
		const one = settled[index];
		return { ...way, winPercent: one.status === 'fulfilled' ? one.value.winPercent : null };
	});
	return pairings.some(({ winPercent }) => winPercent === null)
		? { kind: 'missing', pairings, answer, error }
		: { kind: 'compared', pairings, answer };
}

/**
 * The pairings from most to least even: by how far the percent the backend sent is from 50. The
 * same distance is equal, so 44 and 56 share a group. Equal ones keep the order they were picked
 * in. The distance only orders them and is never shown.
 */
export function byEvenness(pairings: readonly Pairing[]): Pairing[][] {
	const groups = new Map<number, Pairing[]>();
	for (const pairing of pairings) {
		const distance = Math.abs(pairing.winPercent! - 50);
		groups.set(distance, [...(groups.get(distance) ?? []), pairing]);
	}
	return [...groups].sort(([a], [b]) => a - b).map(([, group]) => group);
}
