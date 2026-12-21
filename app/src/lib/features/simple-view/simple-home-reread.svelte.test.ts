/**
 * Simple Home's waiting notice through a read again of the Needs you list (frontend#764): the
 * list goes back to loading on every read, such as after the agreements are accepted, and the
 * notice must not be taken out and put back, or a screen reader reads it again. Made-up codes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import Fixture from './simple-home-reread-fixture.test.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const SENTENCE = '1 match is waiting for you to check.';

beforeEach(() => {
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	myCode.firstName = 'Wren';
	myCode.displayName = 'Wren Hollis';
});
afterEach(async () => {
	await cleanup();
	myCode.reset();
});

async function open() {
	const control: { set?: (status: 'loading' | 'ready' | 'error') => void } = {};
	const ratings = new MyRatings(async () => ({ demonstration: true, ratings: [] }) as never);
	await render(Fixture, { control, ratings });
	const notice = page.getByText(SENTENCE, { exact: true });
	await expect.element(notice).toBeVisible();
	const region = notice.element().closest('[role="status"]');
	if (!region) throw new Error('No status region around the notice');
	return { control, notice: notice.element(), region };
}

describe('Simple Home waiting notice through a read again', () => {
	it('keeps the same notice, and the status region never goes empty', async () => {
		const { control, notice, region } = await open();
		const texts: string[] = [];
		const watch = new MutationObserver(() => texts.push(region.textContent?.trim() ?? ''));
		watch.observe(region, { childList: true, subtree: true, characterData: true });
		control.set?.('loading');
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		control.set?.('ready');
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		watch.disconnect();
		expect(texts.filter((text) => text === '')).toEqual([]);
		expect(page.getByText(SENTENCE, { exact: true }).element()).toBe(notice);
		expect(notice.isConnected).toBe(true);
	});

	it('still hides the notice after a failed read', async () => {
		const { control } = await open();
		control.set?.('error');
		await expect.element(page.getByText(SENTENCE, { exact: true })).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'Check the score', exact: true }))
			.not.toBeInTheDocument();
	});
});
