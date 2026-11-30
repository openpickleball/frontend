// Review finding: a profile whose display name is blank became a row with no name, so its link
// had no accessible name. The name search drops such players; the lookup must too.
import { describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { lookupPlayer } from './lookup.js';

function codeOf(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
}

describe('lookupPlayer with a blank name', () => {
	for (const name of ['', '   ']) {
		it(`answers no players for the display name ${JSON.stringify(name)}`, async () => {
			const code = codeOf('kit');
			const api = createApi({
				baseUrl: 'http://localhost',
				fetch: async () =>
					new Response(JSON.stringify({ code, display_name: name, city: null, region: null }), {
						status: 200,
						headers: { 'Content-Type': 'application/json' }
					})
			});
			expect(await lookupPlayer(code, { api })).toEqual({ ok: true, items: [] });
		});
	}
});
