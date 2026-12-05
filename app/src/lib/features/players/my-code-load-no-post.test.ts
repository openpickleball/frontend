/**
 * Issue #448: an empty `POST me/player` now confirms the details the backend stored at sign-up
 * (backend ADR 0094). When those details were not used on verification, the password changed
 * first, so they may be a stranger's. `load()` must never send that POST: the player has not
 * seen the details.
 */
import { describe, expect, it } from 'vitest';
import { createMyCode } from './my-code.svelte.js';
import type { CreateMyPlayerResult, PlayerCreateIn } from './services.js';

describe('myCode.load for an account with no player', () => {
	it('never posts me/player', async () => {
		const posts: PlayerCreateIn[] = [];
		const deps = {
			fetchMyPlayer: async () => 'none' as const,
			fetchMySignupDetails: async () => 'none' as const,
			createMyPlayer: async (body: PlayerCreateIn = {}): Promise<CreateMyPlayerResult> => {
				posts.push(body);
				return { kind: 'needs-details', fields: {} };
			}
		};
		const mine = createMyCode(deps);
		await mine.load();
		expect(posts).toEqual([]);
	});
});
