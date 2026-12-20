import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { goto } from '$app/navigation';
import { page as appPage } from '$app/state';
import { simpleView } from './simple-view.svelte.js';
import SimpleViewSetting from './simple-view-setting.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/settings') } }));

const OFF_NOTE = 'Simple view is off. You can turn it on again here.';
const theSwitch = () => page.getByRole('switch', { name: 'Simple view' });

beforeEach(() => {
	// Set here, not read from storage, which other test files share.
	simpleView.chosen = false;
	simpleView.offNote = false;
});

afterEach(() => {
	localStorage.removeItem('simple-view');
	vi.mocked(goto).mockClear();
	(appPage.url as URL).pathname = '/settings';
});

describe('the Display section', () => {
	it('has the Simple view switch, off, named and described', async () => {
		await render(SimpleViewSetting);
		await expect.element(page.getByRole('heading', { level: 2, name: 'Display' })).toBeVisible();
		await expect.element(theSwitch()).not.toBeChecked();
		await expect
			.element(theSwitch())
			.toHaveAccessibleDescription('Bigger text and buttons, fewer choices on each screen.');
		expect(page.getByRole('status').elements()).toHaveLength(0);
	});

	it('turns on with Space on the focused switch, and opens "Simple view is on"', async () => {
		await render(SimpleViewSetting);
		await expect.element(theSwitch()).toBeVisible();
		(theSwitch().element() as HTMLElement).focus();
		await userEvent.keyboard(' ');
		await expect.element(theSwitch()).toBeChecked();
		expect(simpleView.active).toBe(true);
		expect(localStorage.getItem('simple-view')).toBe('on');
		expect(goto).toHaveBeenCalledExactlyOnceWith('/simple-view');
	});

	it('turns off by tap: says so, and keeps focus on the switch', async () => {
		simpleView.chosen = true;
		await render(SimpleViewSetting);
		await expect.element(theSwitch()).toBeChecked();
		await theSwitch().click();
		await expect.element(page.getByRole('status')).toHaveTextContent(OFF_NOTE);
		await expect.element(theSwitch()).not.toBeChecked();
		await expect.element(theSwitch()).toHaveFocus();
		expect(simpleView.active).toBe(false);
		// Already on Settings: nothing to open.
		expect(goto).not.toHaveBeenCalled();
	});

	it('says it is off and moves focus to the switch after a turn off from another page', async () => {
		simpleView.chosen = true;
		(appPage.url as URL).pathname = '/';
		await simpleView.turnOff();
		expect(goto).toHaveBeenCalledExactlyOnceWith('/settings');
		await render(SimpleViewSetting);
		await expect.element(page.getByRole('status')).toHaveTextContent(OFF_NOTE);
		await expect.element(theSwitch()).toHaveFocus();
	});

	it('forgets the note when the section closes', async () => {
		simpleView.offNote = true;
		const screen = await render(SimpleViewSetting);
		await expect.element(page.getByRole('status')).toBeVisible();
		screen.unmount();
		expect(simpleView.offNote).toBe(false);
	});
});
