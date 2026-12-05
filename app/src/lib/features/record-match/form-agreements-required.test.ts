/**
 * A player held for new agreement versions (backend ADR 0082) reads the notice's pointer when a
 * match or a correction is refused, never the correction permission copy.
 */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { RecordForm } from './form.svelte.js';

const code = (key: string) => PLAYERS.find((p) => p.key === key)?.code as PlayerCode;

const held = new AppError({
	kind: 'forbidden',
	status: 403,
	code: 'agreements_required',
	message: 'Accept the updated terms at the top of the page, then try again.',
	fields: {}
});

function filled(correcting: boolean): RecordForm {
	const form = new RecordForm(code('tamsin'), { correcting });
	form.partner.code = code('oren');
	form.opponents[0].code = code('kit');
	form.opponents[1].code = code('bea');
	form.games[0] = { a: '11', b: '7' };
	return form;
}

describe('RecordForm on a 403 agreements_required', () => {
	it.each([
		['a correction', true],
		['a new match', false]
	])('points to the notice on %s', async (_, correcting) => {
		const form = filled(correcting);
		await form.send(() => Promise.reject(held));
		expect(form.failure).toEqual({ kind: 'other', message: held.message });
	});
});
