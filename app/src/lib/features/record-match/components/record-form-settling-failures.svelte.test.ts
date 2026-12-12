/**
 * In settling mode the organizer is not a player, so a duplicate 409 and a lost connection must
 * not give player advice ("You may still need to confirm it", a link to a match the member can't
 * open, "Check your matches"). Criterion 9: offline says to check the connection and try again,
 * and what was entered is kept.
 */
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { parseMatchCode, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import type { Draft } from '../draft.js';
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
const DUPLICATE = 'M-7QK2-H9WD-3NFX';

const draft: Draft = {
	format: 'doubles',
	playedOn: '2024-06-01',
	gameTarget: 11,
	scoringType: 'side_out',
	winBy: 2,
	scoreCap: '',
	partner: { code: code('kit'), name: 'Kit Ashdown' },
	opponents: [
		{ code: code('bea'), name: 'Bea Marlowe' },
		{ code: code('oren'), name: 'Oren Quill' }
	],
	games: [
		{ a: '11', b: '9' },
		{ a: '11', b: '6' }
	]
};

const failure = (fields: Partial<AppErrorFields>) =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {}, ...fields });

async function send(cause: AppError) {
	const screen = await render(RecordForm, {
		own: code('tamsin'),
		onrecorded: vi.fn(),
		settle: vi.fn().mockRejectedValue(cause),
		settling: { code: settled, draft, name: 'Tamsin Vale' }
	});
	await screen.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
	await screen.getByRole('button', { name: 'Save the correction' }).click();
	return screen;
}

describe('RecordForm settling failures', () => {
	it('says a duplicate already exists, with no confirm advice, and links back to the match being settled', async () => {
		const screen = await send(
			failure({
				kind: 'duplicate',
				status: 409,
				code: 'duplicate_match',
				message: `This match was already submitted as ${DUPLICATE}.`,
				existingCode: DUPLICATE
			})
		);
		await expect
			.element(screen.getByText('A match with these teams, date and score already exists.'))
			.toBeVisible();
		await expect.element(screen.getByText('Check the correction, then try again.')).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Back to the match' }))
			.toHaveAttribute('href', `/matches/${settled}`);
		const text = screen.container.textContent ?? '';
		expect(text).not.toContain('You may still need to confirm it');
		expect(text).not.toContain('See the match');
		expect(screen.container.querySelector(`a[href="/matches/${DUPLICATE}"]`)).toBeNull();
	});

	it('says to check the connection and try again when offline, and keeps what was entered', async () => {
		const screen = await send(failure({ kind: 'network', status: null, code: 'network' }));
		await expect.element(screen.getByText('Check your connection, then try again.')).toBeVisible();
		await expect.element(screen.getByText('Everything you entered is still here.')).toBeVisible();
		const text = screen.container.textContent ?? '';
		expect(text).not.toContain('may not have been saved');
		expect(text).not.toContain('Check your matches');
		await expect
			.element(screen.getByRole('textbox', { name: 'Reason' }))
			.toHaveValue('Checked the sheet.');
	});
});
