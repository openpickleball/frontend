import { describe, expect, it } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { createMyCode } from './my-code.svelte.js';
import type { MyPlayer } from './types.js';

function player(firstName: string): MyPlayer {
	return {
		code: buildCode('player', '4RWN8TQ') as PlayerCode,
		displayName: 'Tamsin Vale',
		firstName,
		division: null,
		city: '',
		region: '',
		picture: null
	};
}

async function load(firstName: string): Promise<ReturnType<typeof createMyCode>> {
	const mine = createMyCode({
		fetchMyPlayer: async () => player(firstName)
	});
	await mine.load();
	return mine;
}

describe('MyCode first name', () => {
	it('holds the first name the backend sent, and clears it on reset', async () => {
		const mine = await load('Tamsin');
		expect(mine.firstName).toBe('Tamsin');
		mine.reset();
		expect(mine.firstName).toBe('');
	});

	it('is empty when the backend holds none, and the display name is not split', async () => {
		const mine = await load('');
		expect(mine.firstName).toBe('');
		expect(mine.displayName).toBe('Tamsin Vale');
	});
});
