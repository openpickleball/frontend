/** The question on the form when these teams already have a match that day (frontend#783). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	buildCode,
	todayLocal,
	type Match,
	type MatchCode,
	type PlayerCode
} from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { createDraftStore } from '../draft.js';
import type { SubmitAnswer, SubmitFn } from '../service.js';
import RecordForm from './record-form.svelte';

beforeEach(() => sessionStorage.clear());

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code as PlayerCode;
const EARLIER = buildCode('match', 'MAT1111AAAA') as MatchCode;
const player = (key: string) => ({ code: code(key), displayName: key });
/** What the question and the form read of a match. */
const earlier = {
	code: EARLIER,
	status: 'pending',
	teamA: { side: 'a', players: [player('bea'), player('kit')] },
	teamB: { side: 'b', players: [player('tamsin'), player('oren')] },
	games: [{ number: 1, teamA: 7, teamB: 11 }]
} as unknown as Match;
const recorded: SubmitAnswer = {
	match: { code: buildCode('match', 'MAT1111BBBB') } as unknown as Match
};

/** A form with a full match in it, and a service that gives these answers in turn. */
async function setup(...answers: SubmitAnswer[]) {
	const items = new Map<string, string>();
	const drafts = createDraftStore(() => ({
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key)
	}));
	const submit = vi.fn<SubmitFn>(async () => answers.shift()!);
	const onrecorded = vi.fn();
	const onsame = vi.fn();
	const slot = (key: string) => ({ code: code(key), name: key });
	drafts.write(code('tamsin'), {
		format: 'doubles',
		playedOn: todayLocal(),
		gameTarget: 11,
		scoringType: 'side_out',
		winBy: 2,
		scoreCap: '',
		partner: slot('oren'),
		opponents: [slot('bea'), slot('kit')],
		games: [{ a: '11', b: '7' }]
	});
	const props = { own: code('tamsin'), submit, onrecorded, onsame, drafts };
	const screen = await render(RecordForm, props);
	const record = screen.getByRole('button', { name: 'Record and confirm score' });
	const yes = screen.getByRole('button', { name: 'Yes, we played again' });
	const no = screen.getByRole('button', { name: "No, it's the same match" });
	return { screen, submit, onrecorded, onsame, record, yes, no, items };
}

describe('the question on the record form', () => {
	it('takes focus and lists the earlier match, and nothing is recorded', async () => {
		const { screen, record, onrecorded } = await setup({ ask: [earlier] });
		await record.click();
		const box = screen.getByTestId('same-teams');
		await expect.element(box).toHaveFocus();
		const item = box.getByRole('listitem');
		await expect.element(item).toHaveTextContent('11-7 · Waiting for confirmation');
		expect(onrecorded).not.toHaveBeenCalled();
	});

	it('Yes sends the match with the code, and the page hears about the new match', async () => {
		const { record, yes, submit, onrecorded, onsame } = await setup({ ask: [earlier] }, recorded);
		await record.click();
		await yes.click();
		await vi.waitFor(() => expect(onrecorded).toHaveBeenCalledWith(recorded));
		expect(submit.mock.calls.map((call) => call[2]?.separateFrom)).toEqual([[], [EARLIER]]);
		expect(onsame).not.toHaveBeenCalled();
	});

	it('No sends nothing, drops the kept draft and gives the page the match already there', async () => {
		const { record, no, submit, onrecorded, onsame, items } = await setup({ ask: [earlier] });
		await record.click();
		expect(items.size).toBe(1);
		await no.click();
		expect(onsame).toHaveBeenCalledWith(EARLIER);
		expect(items.size).toBe(0);
		expect(submit).toHaveBeenCalledTimes(1);
		expect(onrecorded).not.toHaveBeenCalled();
	});

	it('goes when a score changes', async () => {
		const { screen, record } = await setup({ ask: [earlier] });
		await record.click();
		await expect.element(screen.getByTestId('same-teams')).toBeVisible();
		await screen.getByLabelText("Game 1, opponents' points").fill('4');
		await expect.element(screen.getByTestId('same-teams')).not.toBeInTheDocument();
	});
});
