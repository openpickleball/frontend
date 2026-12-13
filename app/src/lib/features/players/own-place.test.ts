import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import { ownPlace } from './own-place.js';

const PLAYER = {
	code: 'P-TEST-0001' as PlayerCode,
	displayName: 'Wren Hollis',
	firstName: 'Wren',
	division: null,
	city: 'Brook',
	region: 'Reeds',
	picture: null
};

describe('ownPlace', () => {
	it('uses the place myCode holds, with no new request', async () => {
		const read = vi.fn(async () => PLAYER);
		expect(await ownPlace({ region: 'Fen', city: '' }, read)).toEqual({ region: 'Fen', city: '' });
		expect(read).not.toHaveBeenCalled();
	});

	it('reads me/player once when myCode holds none, and sends the text back unchanged', async () => {
		const read = vi.fn(async () => ({ ...PLAYER, region: ' North Fen ' }));
		expect(await ownPlace(null, read)).toEqual({ region: ' North Fen ', city: 'Brook' });
		expect(read).toHaveBeenCalledTimes(1);
	});

	it('is no place for an account with no player', async () => {
		expect(await ownPlace(null, async () => 'none')).toEqual({ region: '', city: '' });
	});

	it('rejects with the failure when the read fails, so it never reads as no place', async () => {
		const failed = new AppError({
			kind: 'network',
			status: 0,
			code: 'x',
			message: 'x',
			fields: {}
		});
		await expect(
			ownPlace(null, async () => {
				throw failed;
			})
		).rejects.toBe(failed);
	});
});
