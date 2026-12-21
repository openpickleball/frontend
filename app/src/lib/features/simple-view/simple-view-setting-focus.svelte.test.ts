/**
 * A tap in Safari does not focus a button, so turning Simple view off on Settings must move focus
 * to the switch itself (frontend#758, criterion 5).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { simpleView } from './simple-view.svelte.js';
import SimpleViewSetting from './simple-view-setting.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn(),
	goto: vi.fn(async () => {})
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/settings') } }));

afterEach(() => {
	localStorage.removeItem('simple-view');
	// turnOn() also dismisses the Home note: leave the next file's note as it found it.
	localStorage.removeItem('simple-view-note');
	simpleView.chosen = false;
	simpleView.offNote = false;
});

describe('turning Simple view off on Settings with a tap that does not focus', () => {
	it('moves focus to the switch', async () => {
		simpleView.chosen = true;
		await render(SimpleViewSetting);
		const theSwitch = page.getByRole('switch', { name: 'Simple view' });
		await expect.element(theSwitch).toBeChecked();
		(document.activeElement as HTMLElement | null)?.blur();
		// A click with no focus, as a tap in Safari is.
		(theSwitch.element() as HTMLElement).click();
		await expect.element(theSwitch).not.toBeChecked();
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Simple view is off. You can turn it on again here.');
		await expect.element(theSwitch).toHaveFocus();
	});
});
