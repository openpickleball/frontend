/**
 * A busy Try again in Simple view keeps its height, with the spinner beside its label
 * (frontend#993), so nothing under it moves. Made-up data only.
 */
import './layout.css';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyClubs } from '#lib/features/clubs/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import { SimpleHomeProblem, loadSimpleHome } from '#lib/features/simple-view/index.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const { default: SimpleHome } = await loadSimpleHome();

const again = page.getByRole('button', { name: 'Try again', exact: true });
const height = () => again.element().getBoundingClientRect().height;
const never = () => new Promise<never>(() => {});

afterEach(async () => {
	await cleanup();
	myCode.reset();
});

async function staysAsHigh() {
	await expect.element(again).toBeVisible();
	const before = height();
	await again.click();
	await expect.element(again).toHaveAttribute('aria-busy', 'true');
	expect(again.element().querySelector('svg')).not.toBeNull();
	expect(height()).toBe(before);
}

it("keeps its height when Simple Home didn't load", async () => {
	await render(SimpleHomeProblem, { retry: never });
	await staysAsHigh();
});

it("keeps its height when the clubs didn't load", async () => {
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	const read = vi
		.fn()
		.mockRejectedValueOnce(new TypeError('Failed to fetch'))
		.mockImplementation(never);
	await render(SimpleHome, {
		ratings: new MyRatings(async () => null),
		clubs: new MyClubs(read),
		waiting: { status: 'ready', count: 0, matches: [] },
		keptDraft: () => false
	});
	await staysAsHigh();
});
