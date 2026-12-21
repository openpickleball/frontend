/** The note on the standard Home that offers Simple view (frontend#764). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import Fixture from './simple-view-note-fixture.test.svelte';
import { SIMPLE_VIEW_NOTE_STORAGE_KEY, simpleView } from './simple-view.svelte.js';

// The note's choice is read when its module loads, and other files' tests may have turned Simple
// view on in this browser, which stores it. Clear it before anything imports the store.
vi.hoisted(() => localStorage.removeItem('simple-view-note'));

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: true, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const TITLE = 'Want bigger text and buttons?';
const SENTENCE =
	'Simple view has bigger text, bigger buttons and fewer choices. You can go back to this view at any time.';

const note = () => page.getByTestId('simple-view-note');
const turnOnButton = () => page.getByRole('button', { name: 'Turn on Simple view' });
const noThanks = () => page.getByRole('button', { name: 'No thanks' });

afterEach(() => {
	simpleView.chosen = false;
	simpleView.noteDismissed = false;
	localStorage.removeItem(SIMPLE_VIEW_NOTE_STORAGE_KEY);
	localStorage.removeItem('simple-view');
	vi.restoreAllMocks();
});

describe('the Simple view note', () => {
	it('says what Simple view is, with Turn on Simple view and No thanks', async () => {
		await render(Fixture);
		await expect.element(note()).toBeVisible();
		await expect.element(note().getByText(TITLE, { exact: true })).toBeVisible();
		await expect.element(note().getByText(SENTENCE, { exact: true })).toBeVisible();
		const buttons = note().getByRole('button').elements();
		expect(buttons.map((button) => button.textContent?.trim())).toEqual([
			'Turn on Simple view',
			'No thanks'
		]);
		// The first is filled, the second an outline button.
		expect(buttons[0]).toHaveClass('bg-secondary');
		expect(buttons[1]).toHaveClass('border-field');
		expect(buttons[1]).not.toHaveClass('bg-secondary');
	});

	it('turns Simple view on', async () => {
		const turnOn = vi.spyOn(simpleView, 'turnOn').mockResolvedValue();
		await render(Fixture);
		await turnOnButton().click();
		expect(turnOn).toHaveBeenCalledOnce();
	});

	it('goes on No thanks, moves focus to the page title, and is stored', async () => {
		await render(Fixture);
		(noThanks().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(note()).not.toBeInTheDocument();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
		expect(localStorage.getItem(SIMPLE_VIEW_NOTE_STORAGE_KEY)).toBe('dismissed');
	});

	it('moves focus to the main area when the page has no title', async () => {
		const screen = await render(Fixture);
		screen.container.querySelector('h1')?.remove();
		await noThanks().click();
		await expect.poll(() => document.activeElement?.id).toBe('main');
	});

	it('does not show once dismissed on this device', async () => {
		simpleView.noteDismissed = true;
		await render(Fixture);
		await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible();
		expect(note().elements()).toHaveLength(0);
	});

	it('does not show while Simple view is on', async () => {
		simpleView.chosen = true;
		await render(Fixture);
		await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible();
		expect(note().elements()).toHaveLength(0);
	});

	it('does not show after Simple view was turned on, then off', async () => {
		await render(Fixture);
		await expect.element(note()).toBeVisible();
		await simpleView.turnOn();
		await simpleView.turnOff();
		await expect.element(note()).not.toBeInTheDocument();
	});
});
