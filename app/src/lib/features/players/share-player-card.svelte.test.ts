import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { DOUBLES } from './player-card-testing.js';
import SharePlayerCard from './share-player-card.svelte';
import { STATS_CODE } from './stats-testing.js';

// The button on Home that opens the player card's dialog (frontend#922). The dialog's code is
// loaded here, at the top, so no test waits for it. The player is made up.
const dialogCode = await import('./player-card-dialog.svelte');

const props = {
	ratings: [DOUBLES],
	code: STATS_CODE,
	name: 'Riley Marsh',
	city: '',
	region: '',
	picture: null
};

afterEach(async () => {
	await cleanup();
	vi.restoreAllMocks();
});

const opener = () => page.getByRole('button', { name: 'Share your player card', exact: true });
const dialog = () => page.getByRole('dialog', { name: 'Share your player card' });

describe('Share your player card', () => {
	it('opens the dialog, and takes focus back when it closes', async () => {
		await render(SharePlayerCard, { ...props, load: async () => dialogCode });
		await expect.element(opener()).toHaveAttribute('aria-expanded', 'false');
		// Pressed in the page, so the button never had focus, as in Safari.
		(opener().element() as HTMLElement).click();
		await expect.element(dialog()).toBeVisible();
		await expect
			.element(page.getByTestId('share-card'))
			.toHaveAccessibleName(/^Riley Marsh\. Doubles rating 3\.62\./);
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(opener()).toHaveFocus();
	});

	it('is there before the dialog has loaded, and a press waits for it', async () => {
		let arrive = () => {};
		const late = new Promise<typeof dialogCode>((resolve) => (arrive = () => resolve(dialogCode)));
		await render(SharePlayerCard, { ...props, load: () => late });
		await opener().click();
		expect(dialog().elements()).toHaveLength(0);
		arrive();
		await expect.element(dialog()).toBeVisible();
	});

	it('says so on a press when the dialog did not load, and tries again', async () => {
		const error = vi.spyOn(toast, 'error');
		let online = false;
		const load = vi.fn(async () => {
			if (!online) throw new TypeError('Failed to fetch');
			return dialogCode;
		});
		await render(SharePlayerCard, { ...props, load });
		await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
		expect(error).not.toHaveBeenCalled();
		await opener().click();
		await vi.waitFor(() =>
			expect(error).toHaveBeenCalledWith("Your player card didn't load.", expect.anything())
		);
		// The background try, then one for the press.
		expect(dialog().elements()).toHaveLength(0);
		online = true;
		await opener().click();
		await expect.element(dialog()).toBeVisible();
	});
});
