/**
 * A whole-code lookup refused by the agreements hold (backend ADR 0082) says `held`, as a name
 * search does, so the page asks the player to accept the updated terms. Review round 1, finding G:
 * it said `other`, and the page showed "We couldn't search just now". Made-up codes only.
 */
import { describe, expect, it } from 'vitest';
import { AGREEMENTS_REQUIRED, createApi } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { lookupPlayer } from './lookup.js';

const CODE = buildCode('player', 'KQ3M7XW') as PlayerCode;

const answering = (status: number, code: string) =>
	createApi({
		baseUrl: 'http://localhost',
		fetch: async () =>
			new Response(JSON.stringify({ code, message: 'Refused.', errors: [] }), {
				status,
				headers: { 'Content-Type': 'application/json' }
			})
	});

describe('lookupPlayer during the agreements hold', () => {
	it('reports the hold', async () => {
		expect(await lookupPlayer(CODE, { api: answering(403, AGREEMENTS_REQUIRED) })).toEqual({
			ok: false,
			kind: 'held',
			retryAfter: null
		});
	});

	it('reports any other 403 as other', async () => {
		expect(await lookupPlayer(CODE, { api: answering(403, 'forbidden') })).toEqual({
			ok: false,
			kind: 'other',
			retryAfter: null
		});
	});
});
