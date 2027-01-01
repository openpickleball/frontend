/**
 * A busy Try again in Simple view keeps its height on a 320px phone too, at the default text size
 * and at 200% (frontend#993). Its label has the same room idle and busy, so it wraps the same.
 * Made-up data only.
 */
import './layout.css';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyClubs } from '#lib/features/clubs/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import { SimpleHomeProblem, loadSimpleHome } from '#lib/features/simple-view/index.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const { default: SimpleHome } = await loadSimpleHome();

const again = page.getByRole('button', { name: 'Try again', exact: true });
const never = () => new Promise<never>(() => {});

afterEach(async () => {
	await cleanup();
	myCode.reset();
	document.documentElement.style.fontSize = '';
	document.body.style.paddingInline = '';
	await page.viewport(414, 896);
});

/** The height of the button, and the width of its icon and of its label. */
function sizes() {
	const button = again.element();
	const width = (selector: string) =>
		button.querySelector(selector)?.getBoundingClientRect().width ?? 0;
	return {
		height: button.getBoundingClientRect().height,
		icon: width('svg'),
		label: width(':scope > span')
	};
}

const PARTS = {
	"Simple Home that didn't load": () => render(SimpleHomeProblem, { retry: never }),
	"clubs that didn't load": () => {
		myCode.status = 'ready';
		myCode.code = 'P-TEST-0001' as PlayerCode;
		const read = vi
			.fn()
			.mockRejectedValueOnce(new TypeError('Failed to fetch'))
			.mockImplementation(never);
		return render(SimpleHome, {
			ratings: new MyRatings(async () => null),
			clubs: new MyClubs(read),
			waiting: { status: 'ready', count: 0, matches: [] },
			keptDraft: () => false
		});
	}
};

describe.each(['100%', '200%'])('Try again at 320px with %s text', (size) => {
	it.each(Object.entries(PARTS))('keeps its size while busy, for %s', async (_name, show) => {
		await page.viewport(320, 800);
		document.documentElement.style.fontSize = size;
		// The page's gutter, which the app shell gives.
		document.body.style.paddingInline = '20px';
		await show();
		await expect.element(again).toBeVisible();
		const idle = sizes();
		await again.click();
		await expect.element(again).toHaveAttribute('aria-busy', 'true');
		await expect.element(again).toHaveAttribute('aria-disabled', 'true');
		// The spinner turns, and the box around a turned square is wider. So stop it first.
		for (const turn of again.element().getAnimations({ subtree: true })) turn.cancel();
		expect(sizes()).toEqual(idle);
		expect(idle.icon).toBeGreaterThan(0);
	});
});
