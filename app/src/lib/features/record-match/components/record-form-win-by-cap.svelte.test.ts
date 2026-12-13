/** The "Win by and score cap" row of the record form (frontend#571). Made-up players. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import {
	parseMatchCode,
	parsePlayerCode,
	todayLocal,
	type Match,
	type PlayerCode
} from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { createDraftStore, type Draft, type DraftStore } from '../draft.js';
import type { SubmitResult } from '../service.js';
import RecordForm from './record-form.svelte';

function code(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}
const tamsin = code('tamsin');
const matchCode = (() => {
	const parsed = parseMatchCode('M-9QF6-RD2K-X3BP');
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
})();
const recorded: SubmitResult = { match: { code: matchCode } as unknown as Match };

const ROW = 'Win by and score cap';
const CAP = 'Score cap (optional)';
const HELP = 'The score a game ends at, even without the win-by margin.';
const BAD_CAP = 'Enter a score cap above the game target, or none.';

beforeEach(() => sessionStorage.clear());

function memoryDrafts(): DraftStore {
	const items = new Map<string, string>();
	return createDraftStore(() => ({
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key)
	}));
}

/** Tamsin against Kit, singles, one game, to 11. */
const draftOf = (a: string, b: string, winBy: 1 | 2, scoreCap: string): Draft => ({
	format: 'singles',
	playedOn: todayLocal(),
	gameTarget: 11,
	scoringType: 'side_out',
	winBy,
	scoreCap,
	partner: { code: null, name: '' },
	opponents: [
		{ code: code('kit'), name: 'Kit Ashdown' },
		{ code: null, name: '' }
	],
	games: [{ a, b }]
});

async function setup(draft: Draft, props: Record<string, unknown> = {}) {
	const submit = vi.fn().mockResolvedValue(recorded);
	const drafts = memoryDrafts();
	drafts.write(tamsin, draft);
	const screen = await render(RecordForm, {
		own: tamsin,
		onrecorded: vi.fn(),
		submit,
		drafts,
		...props
	});
	return { screen, submit };
}

type Screen = Awaited<ReturnType<typeof setup>>['screen'];

const row = (screen: Screen) => screen.getByText(ROW, { exact: true });
const cap = (screen: Screen) => screen.getByLabelText(CAP);
const winBy = (screen: Screen, value: '1' | '2') =>
	screen.getByRole('radio', { name: value, exact: true });
const record = (screen: Screen) => screen.getByRole('button', { name: 'Record and confirm score' });

describe('RecordForm win by and score cap', () => {
	it('is closed for an ordinary match, which sends 2 and no cap', async () => {
		const { screen, submit } = await setup(draftOf('11', '7', 2, ''));
		await expect.element(row(screen)).toBeVisible();
		await expect.element(cap(screen)).not.toBeVisible();
		await record(screen).click();
		await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
		expect(submit.mock.calls[0][0]).toMatchObject({ winBy: 2, scoreCap: null });
	});

	it('opens with a press, and records a 15-14 game to 11 with a cap of 15', async () => {
		const { screen, submit } = await setup(draftOf('15', '14', 2, ''));
		await expect.element(row(screen)).toBeVisible();
		await row(screen).click();
		await expect.element(winBy(screen, '2')).toBeChecked();
		await expect.element(screen.getByRole('group', { name: 'Win by', exact: true })).toBeVisible();
		await expect.element(cap(screen)).toHaveValue('');
		await expect.element(cap(screen)).toHaveAttribute('inputmode', 'numeric');
		await expect.element(cap(screen)).toHaveAccessibleDescription(HELP);
		await cap(screen).fill('15');
		await record(screen).click();
		await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
		expect(submit.mock.calls[0][0]).toMatchObject({
			games: [{ teamA: 15, teamB: 14 }],
			gameTarget: 11,
			winBy: 2,
			scoreCap: 15
		});
	});

	it('opens and closes with the keyboard, and Tab reaches both settings', async () => {
		const { screen } = await setup(draftOf('11', '7', 2, ''));
		await expect.element(row(screen)).toBeVisible();
		(screen.getByRole('radio', { name: 'Side-out' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Tab}{Enter}');
		await expect.element(cap(screen)).toBeVisible();
		await userEvent.keyboard('{Tab}');
		await expect.element(winBy(screen, '2')).toHaveFocus();
		await userEvent.keyboard('{Tab}');
		await expect.element(cap(screen)).toHaveFocus();
		await userEvent.keyboard('{Shift>}{Tab}{Tab}{/Shift}{Enter}');
		await expect.element(cap(screen)).not.toBeVisible();
	});

	it('says what is set when it is closed, and only then', async () => {
		const { screen } = await setup(draftOf('11', '7', 2, ''));
		await expect.element(row(screen)).toBeVisible();
		await row(screen).click();
		await winBy(screen, '1').click();
		await cap(screen).fill('15');
		const both = screen.getByText('Win by 1, score cap 15', { exact: true });
		await expect.element(both).not.toBeInTheDocument();
		await row(screen).click();
		await expect.element(both).toBeVisible();

		await row(screen).click();
		await winBy(screen, '2').click();
		await row(screen).click();
		await expect.element(screen.getByText('Score cap 15', { exact: true })).toBeVisible();
	});

	it.each([
		[1, '', '12', '11'],
		[2, '15', '15', '14']
	] as const)('opens for a draft with win by %i and cap "%s"', async (by, scoreCap, a, b) => {
		const { screen } = await setup(draftOf(a, b, by, scoreCap));
		await expect.element(cap(screen)).toBeVisible();
		await expect.element(cap(screen)).toHaveValue(scoreCap);
		await expect.element(winBy(screen, String(by) as '1' | '2')).toBeChecked();
	});

	it('opens on a bad cap, ties the error to the field and keeps it in sight', async () => {
		const { screen, submit } = await setup(draftOf('11', '7', 2, '11'));
		await expect.element(cap(screen)).toBeVisible();
		await row(screen).click();
		await expect.element(cap(screen)).not.toBeVisible();

		await record(screen).click();
		await expect.element(screen.getByText('Fix 1 thing to record this match')).toBeVisible();
		await expect.element(cap(screen)).toBeVisible();
		await expect.element(cap(screen)).toHaveAttribute('aria-invalid', 'true');
		await expect.element(cap(screen)).toHaveAccessibleDescription(new RegExp(BAD_CAP));
		await expect.element(cap(screen)).toHaveAccessibleDescription(new RegExp(HELP));
		expect(submit).not.toHaveBeenCalled();
		await screen.getByRole('link', { name: BAD_CAP }).click();
		await expect.element(cap(screen)).toHaveFocus();

		// The row can't hide an error.
		await row(screen).click();
		await expect.element(cap(screen)).toBeVisible();

		// Fixing it leaves the settings open, so the field stays under the player's hands.
		await cap(screen).fill('15');
		await expect.element(cap(screen)).not.toHaveAttribute('aria-invalid', 'true');
		await expect.element(cap(screen)).toBeVisible();
		await expect.element(cap(screen)).toHaveFocus();
	});

	it("opens on the backend's win-by error, whose link goes to the chosen margin", async () => {
		const refused = new AppError({
			kind: 'validation',
			status: 422,
			code: 'validation_error',
			message: 'The request is not valid.',
			fields: { win_by: ['Choose a win-by of 1 or 2.'] }
		});
		const submit = vi.fn().mockRejectedValue(refused);
		const { screen } = await setup(draftOf('11', '7', 2, ''), { submit });
		await expect.element(row(screen)).toBeVisible();
		await record(screen).click();
		await expect.element(winBy(screen, '2')).toBeVisible();
		await screen.getByRole('link', { name: 'Choose a win-by of 1 or 2.' }).click();
		await expect.element(winBy(screen, '2')).toHaveFocus();
		const group = document.getElementById('win-by')!;
		expect(group.getAttribute('aria-invalid')).toBe('true');
		const described = document.getElementById(group.getAttribute('aria-describedby')!);
		expect(described?.textContent).toContain('Choose a win-by of 1 or 2.');
	});

	it("corrects from the match's own settings, and an emptied cap goes as none", async () => {
		const { screen, submit } = await setup(draftOf('', '', 2, ''), {
			correcting: { code: matchCode, draft: draftOf('11', '7', 1, '15') }
		});
		await expect.element(cap(screen)).toHaveValue('15');
		await expect.element(winBy(screen, '1')).toBeChecked();
		await cap(screen).fill('');
		await screen.getByRole('button', { name: 'Save the correction' }).click();
		await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
		expect(submit.mock.calls[0][0]).toMatchObject({ winBy: 1, scoreCap: null });
	});

	it("settles from the match's own settings and sends both", async () => {
		const settle = vi.fn().mockResolvedValue(recorded);
		const { screen } = await setup(draftOf('', '', 2, ''), {
			settle,
			settling: { code: matchCode, draft: draftOf('15', '14', 2, '15'), name: 'Tamsin Vale' }
		});
		await expect.element(cap(screen)).toHaveValue('15');
		await screen.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
		await screen.getByRole('button', { name: 'Save the correction' }).click();
		await vi.waitFor(() => expect(settle).toHaveBeenCalledOnce());
		expect(settle.mock.calls[0][1]).toMatchObject({ winBy: 2, scoreCap: 15 });
	});
});
