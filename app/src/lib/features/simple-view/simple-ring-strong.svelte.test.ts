/**
 * Simple pages draw the reliability ring's empty parts at 3 to 1 (frontend#764): every meter
 * on them is a strong one. Made-up players and ratings only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { MyClubs } from '#lib/features/clubs/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import SimpleHelp from './simple-help.svelte';
import SimpleHome from './simple-home.svelte';
import { BOTH, openPlayer } from './testing/simple-player.js';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

afterEach(async () => {
	await cleanup();
	myCode.reset();
});

/** The stroke class of every part of every ring on the page. */
function strokes(): string[] {
	return [...document.querySelectorAll('[data-slot="reliability-meter"] svg path')].map(
		(part) => [...part.classList].find((c) => c.startsWith('stroke-')) ?? ''
	);
}

async function expectStrong(): Promise<void> {
	await expect.element(page.getByRole('img', { name: /^Reliability: / }).first()).toBeVisible();
	const all = strokes();
	expect(all.length).toBeGreaterThan(0);
	expect(all).not.toContain('stroke-line');
	expect(all).toContain('stroke-faint');
}

describe('the reliability ring on Simple pages', () => {
	it('is strong on Simple Home', async () => {
		myCode.status = 'ready';
		myCode.code = 'P-TEST-0001' as never;
		myCode.firstName = 'Wren';
		render(SimpleHome, {
			ratings: new MyRatings(async () => BOTH as never),
			clubs: new MyClubs(async () => []),
			waiting: { status: 'ready', count: 0, matches: [] } as never,
			keptDraft: () => false
		});
		await expectStrong();
	});

	it('is strong on a Simple player page', async () => {
		openPlayer();
		await expectStrong();
	});

	it('is strong in Get help', async () => {
		render(SimpleHelp, { copyText: async () => {} });
		await expectStrong();
	});
});
