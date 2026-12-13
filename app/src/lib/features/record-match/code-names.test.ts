// Two codes looked up as the connection came back must not keep asking for each other.
import { expect, it } from 'vitest';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { CodeNames } from './code-names.js';
import type { Slot } from './form.svelte.js';

const slotWith = (key: string): Slot => {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return { code: parsed.value, name: '', text: '', error: '', notFound: false };
};

it('asks each code once more, and no more, when every lookup keeps failing', async () => {
	const slots = [slotWith('oren'), slotWith('kit')];
	const fails: (() => void)[] = [];
	const asked: PlayerCode[] = [];
	const names = new CodeNames(
		(code) => {
			asked.push(code);
			return new Promise((resolve) =>
				fails.push(() => resolve({ ok: false, kind: 'offline', retryAfter: null }))
			);
		},
		() => slots
	);
	names.fill();
	names.fill();
	for (let round = 0; round < 6 && fails.length > 0; round++) {
		fails.shift()!();
		await new Promise((r) => setTimeout(r));
	}
	const [oren, kit] = slots.map((slot) => slot.code);
	expect(asked).toEqual([oren, kit, oren, kit]);
});
