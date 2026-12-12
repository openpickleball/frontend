/**
 * A correction's answer that lands after the form is gone (the member left the page) must not
 * call `onrecorded`, which would send the member to `/organizer` from wherever they are now.
 */
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { parseMatchCode, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import type { Draft } from '../draft.js';
import type { SubmitResult } from '../service.js';
import RecordForm from './record-form.svelte';

function code(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}
const settled = (() => {
	const parsed = parseMatchCode('M-9QF6-RD2K-X3BP');
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
})();

const draft: Draft = {
	format: 'singles',
	playedOn: '2024-06-01',
	gameTarget: 11,
	scoringType: 'side_out',
	winBy: 2,
	scoreCap: '',
	partner: { code: null, name: '' },
	opponents: [
		{ code: code('bea'), name: 'Bea Marlowe' },
		{ code: null, name: '' }
	],
	games: [{ a: '11', b: '9' }]
};

it('drops an answer that comes after the form is gone', async () => {
	let answer: (value: SubmitResult) => void = () => {};
	const onrecorded = vi.fn();
	const screen = await render(RecordForm, {
		own: code('tamsin'),
		onrecorded,
		settle: vi.fn(() => new Promise<SubmitResult>((done) => (answer = done))),
		settling: { code: settled, draft, name: 'Tamsin Vale' }
	});
	await screen.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
	await screen.getByRole('button', { name: 'Save the correction' }).click();
	await expect.element(screen.getByRole('button', { name: 'Saving…' })).toBeVisible();
	screen.unmount();
	answer({ match: { code: settled } as unknown as SubmitResult['match'] });
	await new Promise((done) => setTimeout(done, 100));
	expect(onrecorded).not.toHaveBeenCalled();
});
