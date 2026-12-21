/**
 * A form edited while its match is being checked (frontend#783, review round 1). When the answer was
 * the question about an earlier match, nothing showed at all: the question is about the values that
 * were sent, and they are gone. Made-up players.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	buildCode,
	todayLocal,
	type Match,
	type MatchCode,
	type PlayerCode
} from '#lib/domain/index.js';
import { createDraftStore } from '../draft.js';
import type { SubmitAnswer, SubmitFn } from '../service.js';
import RecordForm from './record-form.svelte';

beforeEach(() => sessionStorage.clear());

const codeOf = (random: string) => buildCode('player', random) as PlayerCode;
const own = codeOf('SAM1111');
const earlier = { code: buildCode('match', 'MAT1111AAAA') as MatchCode } as Match;

it('says that the match was not recorded, and to record it again', async () => {
	const items = new Map<string, string>();
	const drafts = createDraftStore(() => ({
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key)
	}));
	drafts.write(own, {
		format: 'singles',
		playedOn: todayLocal(),
		gameTarget: 11,
		scoringType: 'side_out',
		winBy: 2,
		scoreCap: '',
		partner: { code: null, name: '' },
		opponents: [
			{ code: codeOf('RBN1111'), name: 'Bea Marlowe' },
			{ code: null, name: '' }
		],
		games: [{ a: '11', b: '7' }]
	});
	const answer = Promise.withResolvers<SubmitAnswer>();
	const submit = vi.fn<SubmitFn>(() => answer.promise);
	const onrecorded = vi.fn();
	const screen = await render(RecordForm, { own, submit, drafts, onrecorded });
	await screen.getByRole('button', { name: 'Record and confirm score' }).click();
	expect(submit).toHaveBeenCalledOnce();
	await screen.getByLabelText("Game 1, opponents' points").fill('4');
	answer.resolve({ ask: [earlier] });

	const notice = screen.getByRole('alert');
	await expect.element(notice).toHaveFocus();
	await expect.element(notice.getByText("We couldn't record this match")).toBeVisible();
	const why = "You changed it while we were checking it, so it wasn't recorded. Record it again.";
	await expect.element(notice.getByText(why)).toBeVisible();
	await expect.element(screen.getByTestId('same-teams')).not.toBeInTheDocument();
	expect(onrecorded).not.toHaveBeenCalled();
});
