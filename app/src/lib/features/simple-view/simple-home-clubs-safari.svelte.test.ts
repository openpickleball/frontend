/**
 * Safari gives a pressed button no focus (frontend#993). So when Try again for the clubs fails again
 * on Simple Home, nothing has focus, and it must not jump to the title. Made-up data only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyClubs } from '#lib/features/clubs/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import SimpleHome from './simple-home.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

afterEach(async () => {
	await cleanup();
	myCode.reset();
});

it('leaves focus where it is when the clubs fail again', async () => {
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	const read = vi.fn(async () => {
		throw new AppError({ kind: 'network', status: null, code: 'x', message: 'x', fields: {} });
	});
	await render(SimpleHome, {
		ratings: new MyRatings(async () => null),
		clubs: new MyClubs(read),
		waiting: { status: 'ready', count: 0, matches: [] },
		keptDraft: () => false
	});
	const again = page.getByRole('button', { name: 'Try again', exact: true });
	await expect.element(again).toBeVisible();
	(document.activeElement as HTMLElement | null)?.blur();
	expect(document.activeElement).toBe(document.body);
	// Pressed in the page, which gives the button no focus.
	(again.element() as HTMLElement).click();
	await expect.element(again).toHaveAttribute('aria-busy', 'false');
	await expect.poll(() => read.mock.calls.length).toBe(2);
	await new Promise((done) => requestAnimationFrame(done));
	expect(document.activeElement).toBe(document.body);
});
