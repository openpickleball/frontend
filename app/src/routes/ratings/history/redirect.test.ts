import { afterEach, describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { buildCode } from '#lib/domain/index.js';
import { myCode } from '#lib/features/players/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import { load } from './+page.js';

// /ratings/history is part of the player's own Ratings and stats page now. A made-up player.

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const url = (path: string) => ({ url: new URL(`http://localhost${path}`) }) as never;

async function redirectOf(path: string): Promise<unknown> {
	try {
		await load(url(path));
	} catch (error) {
		return isRedirect(error) ? error : undefined;
	}
	return undefined;
}

afterEach(() => myCode.reset());

describe('/ratings/history', () => {
	it("goes to the player's own Ratings and stats page", async () => {
		myCode.code = CODE;
		expect(await redirectOf('/ratings/history')).toMatchObject({
			status: 308,
			location: `/players/${CODE}/ratings`
		});
	});

	it('keeps the format picked', async () => {
		myCode.code = CODE;
		expect(await redirectOf('/ratings/history?format=singles')).toMatchObject({
			status: 308,
			location: `/players/${CODE}/ratings?format=singles`
		});
	});

	it('drops a format the app does not know', async () => {
		myCode.code = CODE;
		expect(await redirectOf('/ratings/history?format=nonsense')).toMatchObject({
			location: `/players/${CODE}/ratings`
		});
	});
});
