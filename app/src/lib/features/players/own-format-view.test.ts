import { describe, expect, it } from 'vitest';
import type { MatchFormat } from '#lib/domain/index.js';
import { OwnFormatView } from './own-format-view.svelte.js';

// What `insights-summary.test.ts` doesn't check of the shared view: the player it asks about, and
// an answer of null. Made-up codes.
const PLAYER_A = 'P-AAAA-AAAA';
const PLAYER_B = 'P-BBBB-BBBB';

/** A view that answers each format with `answers`, and the calls it made. */
function viewOf(answers: Partial<Record<MatchFormat, string | null>>) {
	const calls: string[] = [];
	const view = new OwnFormatView<string>(async (player, format) => {
		calls.push(`${player} ${format}`);
		return answers[format] ?? null;
	});
	return { view, calls };
}

describe('OwnFormatView', () => {
	it('asks about the player it is loaded for, once per format', async () => {
		const { view, calls } = viewOf({ doubles: 'both', singles: 'alone' });
		await view.load(PLAYER_A, 'doubles');
		expect([view.status, view.answer]).toEqual(['ready', 'both']);
		await view.load(PLAYER_A, 'singles');
		await view.load(PLAYER_A, 'doubles');
		await view.load(PLAYER_B, 'doubles');
		expect(calls).toEqual([`${PLAYER_A} doubles`, `${PLAYER_A} singles`, `${PLAYER_B} doubles`]);
	});

	it('is hidden for an answer of null, and does not ask for that format again', async () => {
		const { view, calls } = viewOf({ singles: 'alone' });
		await expect(view.load(PLAYER_A, 'doubles')).resolves.toBe(true);
		expect([view.status, view.answer, view.errorKind]).toEqual(['hidden', null, null]);
		await view.load(PLAYER_A, 'singles');
		expect(view.status).toBe('ready');
		void view.load(PLAYER_A, 'doubles');
		expect(view.status).toBe('hidden');
		expect(calls).toHaveLength(2);
	});
});
