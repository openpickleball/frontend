/**
 * A fast on-then-off on Settings (frontend#764, comment 1 on the issue): the switch is turned on,
 * then off again while `/simple-view` is still loading. That load then sends the player back to
 * Settings, and SvelteKit blurs the switch on the way. Focus must end on the switch again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { AfterNavigate } from '$app/navigation';
import { simpleView } from './simple-view.svelte.js';
import SimpleViewSetting from './simple-view-setting.svelte';

const navigation = vi.hoisted(() => ({
	after: [] as ((navigation: AfterNavigate) => void)[]
}));

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({
	beforeNavigate: vi.fn(),
	afterNavigate: vi.fn((callback: (navigation: AfterNavigate) => void) => {
		navigation.after.push(callback);
	}),
	goto: vi.fn(async () => {})
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/settings') } }));

/** SvelteKit's end of a navigation: focus reset to the body, then the afterNavigate callbacks. */
function arrive(path: string): void {
	(document.activeElement as HTMLElement | null)?.blur();
	const to = { url: new URL(`http://localhost${path}`) };
	for (const callback of navigation.after) callback({ to } as unknown as AfterNavigate);
}

beforeEach(() => {
	navigation.after = [];
});
afterEach(() => {
	localStorage.removeItem('simple-view');
	simpleView.chosen = false;
	simpleView.offNote = false;
});

describe('Simple view turned on, then off again before its page loaded', () => {
	it('puts focus back on the switch when the pending load lands on Settings again', async () => {
		await render(SimpleViewSetting);
		const theSwitch = page.getByRole('switch', { name: 'Simple view' });
		await expect.element(theSwitch).not.toBeChecked();
		// On: the app starts to open `/simple-view`, which is still loading.
		(theSwitch.element() as HTMLElement).click();
		await expect.element(theSwitch).toBeChecked();
		// Off again, still on Settings.
		(theSwitch.element() as HTMLElement).click();
		await expect.element(theSwitch).not.toBeChecked();
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Simple view is off. You can turn it on again here.');
		// The load redirects to Settings, which blurs the switch.
		arrive('/settings');
		await expect.element(theSwitch).toHaveFocus();
		expect(simpleView.active).toBe(false);
		expect(simpleView.offNote).toBe(true);
	});

	it('takes no focus on an ordinary arrival at Settings', async () => {
		await render(SimpleViewSetting);
		const theSwitch = page.getByRole('switch', { name: 'Simple view' });
		await expect.element(theSwitch).toBeVisible();
		arrive('/settings');
		expect(document.activeElement).toBe(document.body);
	});

	it('takes no focus when the navigation ends on another page', async () => {
		simpleView.offNote = true;
		await render(SimpleViewSetting);
		const theSwitch = page.getByRole('switch', { name: 'Simple view' });
		await expect.element(theSwitch).toBeVisible();
		arrive('/players');
		expect(document.activeElement).toBe(document.body);
	});
});
