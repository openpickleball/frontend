/**
 * CI fix round (issue #448). `peek()` checked only that the status was still idle after its read.
 * A sign-out during the read, then another account signing in, calls `reset()` and leaves the
 * status idle again, so the previous account's code would show for the new one. A read that
 * started before a reset must be dropped. Made-up details.
 */
import { describe, expect, it } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { createMyCode } from './my-code.svelte.js';
import type { MyPlayer } from './types.js';

const PREVIOUS: MyPlayer = {
	code: buildCode('player', '4RWN8TQ') as PlayerCode,
	displayName: 'Odile Varnum',
	firstName: 'Odile',
	division: null,
	city: '',
	region: '',
	picture: null
};

describe('myCode.peek after a reset', () => {
	it("drops the previous account's code when a reset lands during the read", async () => {
		let answer: (player: MyPlayer) => void = () => undefined;
		const mine = createMyCode({
			fetchMyPlayer: () => new Promise<MyPlayer>((resolve) => (answer = resolve))
		});
		const peeking = mine.peek();
		mine.reset();
		answer(PREVIOUS);
		await peeking;
		expect(mine.status).toBe('idle');
		expect(mine.code).toBeNull();
		expect(mine.displayName).toBeNull();
	});
});
