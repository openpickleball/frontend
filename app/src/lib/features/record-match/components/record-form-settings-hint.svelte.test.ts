/**
 * The line in the error summary that points to "Win by and score cap" when one of them could explain
 * a refused score (frontend#571). Made-up players.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import {
	parseMatchCode,
	parsePlayerCode,
	todayLocal,
	type Match,
	type PlayerCode
} from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { noDrafts, type Draft } from '../draft.js';
import type { SubmitResult } from '../service.js';
import RecordForm from './record-form.svelte';

function code(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}
const matchCode = (() => {
	const parsed = parseMatchCode('M-9QF6-RD2K-X3BP');
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
})();
const recorded: SubmitResult = { match: { code: matchCode } as unknown as Match };

const HINT = 'Played to a score cap, or win by 1? Set it in Scoring.';
const PAST_TARGET = 'Game 1: a game played past the target ends when one team leads by 2.';

beforeEach(() => sessionStorage.clear());

/** Tamsin against Kit, singles, to 11, win by 2 with no cap. */
const draftOf = (...games: [string, string][]): Draft => ({
	format: 'singles',
	playedOn: todayLocal(),
	gameTarget: 11,
	scoringType: 'side_out',
	winBy: 2,
	scoreCap: '',
	partner: { code: null, name: '' },
	opponents: [
		{ code: code('kit'), name: 'Kit Ashdown' },
		{ code: null, name: '' }
	],
	games: games.map(([a, b]) => ({ a, b }))
});

async function setup(draft: Draft, props: Record<string, unknown> = {}) {
	const submit = vi.fn().mockResolvedValue(recorded);
	const screen = await render(RecordForm, {
		own: code('tamsin'),
		onrecorded: vi.fn(),
		submit,
		drafts: { ...noDrafts, read: () => draft },
		...props
	});
	return { screen, submit };
}
type Screen = Awaited<ReturnType<typeof setup>>['screen'];

const record = (screen: Screen) => screen.getByRole('button', { name: 'Record and confirm score' });
const save = (screen: Screen) => screen.getByRole('button', { name: 'Save the correction' });
const hint = (screen: Screen) => screen.getByRole('link', { name: HINT, exact: true });
const cap = (screen: Screen) => screen.getByLabelText('Score cap (optional)');
const summary = (screen: Screen) => screen.container.querySelector('summary')!;

describe('the score cap and win by line in the error summary', () => {
	it('opens the row and moves focus to it, and the score then goes through', async () => {
		const { screen, submit } = await setup(draftOf(['15', '14']));
		await record(screen).click();
		await expect.element(hint(screen)).toBeVisible();
		// It is not an error: the count and the backend's message stay as they were.
		await expect.element(screen.getByText('Fix 1 thing to record this match')).toBeVisible();
		await expect.element(screen.getByRole('link', { name: PAST_TARGET })).toBeVisible();
		expect(screen.container.querySelectorAll('#error-summary li')).toHaveLength(1);
		await expect.element(cap(screen)).not.toBeVisible();

		await hint(screen).click();
		await expect.element(cap(screen)).toBeVisible();
		expect(document.activeElement).toBe(summary(screen));

		await cap(screen).fill('15');
		await expect.element(hint(screen)).not.toBeInTheDocument();
		await record(screen).click();
		await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
		expect(submit.mock.calls[0][0]).toMatchObject({ winBy: 2, scoreCap: 15 });
	});

	it('works with the keyboard, also when the row is already open', async () => {
		const { screen } = await setup(draftOf(['15', '14']));
		await record(screen).click();
		await expect.element(hint(screen)).toBeVisible();
		for (let press = 0; press < 2; press++) {
			(hint(screen).element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await expect.element(cap(screen)).toBeVisible();
			await vi.waitFor(() => expect(document.activeElement).toBe(summary(screen)));
		}
		await userEvent.keyboard('{Tab}');
		await expect.element(screen.getByRole('radio', { name: '2', exact: true })).toHaveFocus();
	});

	it.each([
		['11', '10'],
		['10', '11'],
		['12', '11']
	])('shows for %s-%s', async (a, b) => {
		const { screen } = await setup(draftOf([a, b]));
		await record(screen).click();
		await expect.element(hint(screen)).toBeVisible();
	});

	it('shows once, however many games it could explain', async () => {
		const { screen } = await setup(draftOf(['15', '14'], ['10', '11'], ['12', '11']));
		await record(screen).click();
		await expect.element(screen.getByText('Fix 3 things to record this match')).toBeVisible();
		await expect.element(hint(screen)).toBeVisible();
		expect(hint(screen).elements()).toHaveLength(1);
	});

	it.each([
		['15', '12'],
		['11', '11'],
		['9', '8']
	])('goes when the score becomes %s-%s, which no setting explains', async (a, b) => {
		const { screen } = await setup(draftOf(['15', '14']));
		await record(screen).click();
		await expect.element(hint(screen)).toBeVisible();
		await screen.getByLabelText("Game 1, your team's points").fill(a);
		await screen.getByLabelText("Game 1, opponents' points").fill(b);
		await expect.element(hint(screen)).not.toBeInTheDocument();
		await expect.element(screen.getByText('Fix 1 thing to record this match')).toBeVisible();
	});

	it('goes once win by is 1, though the score is still refused', async () => {
		// 15-14 is won by one point. 13-11 to 11 is not a score of a win-by-1 match.
		const { screen } = await setup(draftOf(['15', '14'], ['13', '11']));
		await record(screen).click();
		await hint(screen).click();
		await screen.getByRole('radio', { name: '1', exact: true }).click();
		await expect.element(hint(screen)).not.toBeInTheDocument();
		await expect.element(screen.getByText('Fix 1 thing to record this match')).toBeVisible();
	});

	it('shows when correcting a match', async () => {
		const { screen } = await setup(draftOf(), {
			drafts: noDrafts,
			correcting: { code: matchCode, draft: draftOf(['15', '14']) }
		});
		await save(screen).click();
		await hint(screen).click();
		await expect.element(cap(screen)).toBeVisible();
		expect(document.activeElement).toBe(summary(screen));
	});

	it('shows when settling a dispute', async () => {
		const { screen } = await setup(draftOf(), {
			drafts: noDrafts,
			settle: vi.fn(),
			settling: { code: matchCode, draft: draftOf(['15', '14']), name: 'Tamsin Vale' }
		});
		await screen.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
		await save(screen).click();
		await hint(screen).click();
		await expect.element(cap(screen)).toBeVisible();
		expect(document.activeElement).toBe(summary(screen));
	});

	it('shows at once for a queued match the backend refused, which a cap then fixes', async () => {
		const { screen, submit } = await setup(draftOf(), {
			drafts: noDrafts,
			fixing: { form: draftOf(['15', '14']), fields: { 'games.0': [PAST_TARGET] } }
		});
		await hint(screen).click();
		await cap(screen).fill('15');
		await record(screen).click();
		await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
		expect(submit.mock.calls[0][0]).toMatchObject({ winBy: 2, scoreCap: 15 });
	});
});
