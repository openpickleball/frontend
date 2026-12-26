/**
 * Helpers for the tests of Try a score that press on the page: made-up players, answers and
 * refusals, and the page in singles with a chance on it.
 */
import { expect, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import MatchChanceForm from './match-chance.svelte';
import type { ScoreChange, ScoreQuestion } from './score-change.js';
import type { ChanceAnswerable, ChanceQuestion } from './services.js';

const ME = buildCode('player', '4RWN8TQ') as PlayerCode;
const ADA = buildCode('player', '9HJD3XK') as PlayerCode;

export const scoreButton = () => page.getByRole('button', { name: 'See the change' });
export const scoreKind = () => page.getByLabelText('Kind of match');
export const mine = (game = 1) => page.getByLabelText(`Game ${game}, your team's points`);
export const theirs = (game = 1) => page.getByLabelText(`Game ${game}, opponents' points`);
export const scoreFigure = () => page.getByTestId('score-change');

/** A made-up change for the question that was asked. */
export const changeFor = async (question: ScoreQuestion): Promise<ScoreChange> => ({
	format: question.format,
	kind: question.kind,
	gameTarget: question.gameTarget,
	winBy: question.winBy,
	bestOf: question.bestOf,
	games: question.games,
	outcome: 'estimated',
	change: 0.0213,
	explanation: null,
	unrated: [],
	demonstration: true
});

const KINDS: Record<number, AppErrorKind> = { 404: 'not_found', 422: 'validation' };

/** A failed call by its status, null for no connection, with the fields a 422 names. */
export const failure = (status: number | null, fields: Record<string, string[]> = {}) =>
	new AppError({
		kind: status === null ? 'network' : (KINDS[status] ?? 'server'),
		status,
		code: 'x',
		message: 'The shared words.',
		fields
	});

/** The page in singles with a chance on it, and Try a score under it. */
export async function openScore({
	fetch = changeFor,
	sameAccount = async () => true
}: {
	fetch?: (question: ScoreQuestion) => Promise<ScoreChange>;
	sameAccount?: () => Promise<boolean>;
} = {}) {
	const score = {
		fetch: vi.fn(fetch),
		available: vi.fn(async (): Promise<ChanceAnswerable> => 'on'),
		sameAccount: vi.fn(sameAccount)
	};
	await render(MatchChanceForm, {
		own: ME,
		name: 'Tamsin Vale',
		format: 'singles',
		lookup: async (wanted: PlayerCode) => ({
			ok: true as const,
			items: [{ code: wanted, name: 'Ada Finch' }]
		}),
		deps: {
			fetch: async (question: ChanceQuestion) => ({
				format: question.format,
				gameTarget: 11,
				winBy: 2,
				bestOf: 1,
				winPercent: 62,
				players: [],
				unrated: [],
				demonstration: true
			}),
			available: async () => 'on' as const
		},
		score
	});
	await page.getByLabelText('Your opponent: name or OPEN Code').fill(ADA);
	await userEvent.keyboard('{Enter}');
	await expect.element(page.getByRole('button', { name: 'Remove Ada Finch' })).toBeVisible();
	await page.getByRole('button', { name: 'Check your chance' }).click();
	await expect.element(scoreButton()).toBeVisible();
	return score;
}

/** A league match with these games, your points first. */
export async function fillScore(...games: [string, string][]) {
	await scoreKind().selectOptions('League');
	for (const [index, [a, b]] of games.entries()) {
		if (index > 0) await page.getByRole('button', { name: 'Add a game' }).click();
		await mine(index + 1).fill(a);
		await theirs(index + 1).fill(b);
	}
}
