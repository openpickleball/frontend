import { describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { buildCode } from '#lib/domain/index.js';
import { load } from './+page.js';

// /players/[code]/ratings is Insights now. A made-up player.

const CODE = buildCode('player', '4RWN8TQ');

function redirectOf(path: string): unknown {
	try {
		load({ params: { code: CODE }, url: new URL(`http://localhost${path}`) } as never);
	} catch (error) {
		return isRedirect(error) ? error : undefined;
	}
	return undefined;
}

describe('/players/[code]/ratings', () => {
	it('goes to Insights', () => {
		expect(redirectOf(`/players/${CODE}/ratings`)).toMatchObject({
			status: 308,
			location: `/players/${CODE}/insights`
		});
	});

	it('keeps the format picked', () => {
		expect(redirectOf(`/players/${CODE}/ratings?format=singles`)).toMatchObject({
			location: `/players/${CODE}/insights?format=singles`
		});
	});

	it('drops a format the app does not know', () => {
		expect(redirectOf(`/players/${CODE}/ratings?format=nonsense`)).toMatchObject({
			location: `/players/${CODE}/insights`
		});
	});
});
