import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { readQr } from '#lib/ui/qr-code/qr-code-testing.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import ShareProfile from './share-profile.svelte';

// Share profile on Home (frontend#898). A made-up code. The dialog's code is loaded here, at the
// top, so no test waits for it.
const dialogCode = await import('./share-profile-dialog.svelte');
const load = async () => dialogCode;

const CODE = 'P-4RWN-8TQ3';
const LINK = 'https://app.openpb.org/players/P-4RWN-8TQ3';

const share = vi.fn(async (data: ShareData) => void data);
const writeText = vi.fn(async (text: string) => void text);

/** Put fakes on the real navigator. Stubbing the whole object breaks its methods. */
function device({ shares, canShare }: { shares: boolean; canShare?: () => boolean }) {
	const set = (name: string, value: unknown) =>
		Object.defineProperty(navigator, name, { configurable: true, value });
	set('share', shares ? share : undefined);
	set('canShare', canShare);
	set('clipboard', { writeText });
}

beforeEach(() => {
	share.mockReset().mockResolvedValue(undefined);
	writeText.mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
	await cleanup();
	vi.restoreAllMocks();
	// Dropping the own property uncovers the browser's own again.
	for (const name of ['share', 'canShare', 'clipboard']) Reflect.deleteProperty(navigator, name);
});

const opener = () => page.getByRole('button', { name: 'Share profile', exact: true });
const dialog = () => page.getByRole('dialog', { name: 'Share your profile' });
const button = (name: string) => dialog().getByRole('button', { name, exact: true });

/** The names of the dialog's buttons but Close: what the player can do. */
const actions = () =>
	[...dialog().element().querySelectorAll('button')]
		.map((one) => one.getAttribute('aria-label') ?? one.textContent!.trim())
		.filter((name) => name !== 'Close');

async function openDialog() {
	await render(ShareProfile, { code: CODE, load });
	await opener().click();
	await expect.element(dialog()).toBeVisible();
}

describe('the dialog', () => {
	it('shows a QR code of the link, the link and who can open it', async () => {
		device({ shares: true });
		await openDialog();
		const qr = dialog().getByRole('img', { name: 'QR code for your profile link' }).element();
		const read = readQr(qr.querySelector('path')!.getAttribute('d')!, qr.getAttribute('viewBox')!);
		expect(read).toEqual({ text: LINK, level: 'M', quietZone: 4 });
		await expect.element(dialog().getByTestId('profile-link')).toHaveTextContent(LINK);
		await expect
			.element(
				dialog().getByText(
					'Anyone with an OPEN account can open your profile. Anyone else is asked to sign up first.'
				)
			)
			.toBeVisible();
	});

	it('gives focus back to Share profile when it closes', async () => {
		device({ shares: true });
		await render(ShareProfile, { code: CODE, load });
		// Pressed in the page, so the button never had focus, as in Safari.
		(opener().element() as HTMLElement).click();
		await expect.element(dialog()).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(opener()).toHaveFocus();
	});
});

describe('where the device can share', () => {
	it('shares the link and one fixed line, with no name and no rating', async () => {
		device({ shares: true, canShare: () => true });
		await openDialog();
		expect(actions()).toEqual(['Share link']);
		await button('Share link').click();
		expect(share.mock.calls).toEqual([[{ text: 'My OPEN Pickleball profile', url: LINK }]]);
		expect(writeText).not.toHaveBeenCalled();
	});

	it('says nothing when the player closes the share menu', async () => {
		device({ shares: true });
		share.mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
		await openDialog();
		const before = dialog().element().textContent;
		await button('Share link').click();
		await vi.waitFor(() => expect(share).toHaveBeenCalledTimes(1));
		await expect.element(button('Share link')).toBeEnabled();
		expect(dialog().element().textContent).toBe(before);
		expect(dialog().getByRole('alert').elements()).toHaveLength(0);
	});

	it('offers Copy link in its place when the share menu fails', async () => {
		device({ shares: true });
		share.mockRejectedValue(new DOMException('Not allowed', 'NotAllowedError'));
		await openDialog();
		await button('Share link').click();
		await expect
			.element(dialog().getByRole('alert'))
			.toHaveTextContent("We couldn't open the share menu. Copy the link instead.");
		expect(actions()).toEqual(['Copy link']);
		await button('Copy link').click();
		expect(writeText.mock.calls).toEqual([[LINK]]);
		await expect.element(dialog().getByRole('status')).toHaveTextContent('Link copied.');
		expect(dialog().getByRole('alert').elements()).toHaveLength(0);
	});

	it('starts over each time it opens', async () => {
		device({ shares: true });
		share.mockRejectedValueOnce(new Error('no'));
		await openDialog();
		await button('Share link').click();
		await expect.element(button('Copy link')).toBeVisible();
		await button('Close').click();
		await expect.element(dialog()).not.toBeInTheDocument();
		await opener().click();
		await expect.element(button('Share link')).toBeVisible();
		expect(dialog().getByRole('alert').elements()).toHaveLength(0);
	});

	it('opens one share menu at a time', async () => {
		device({ shares: true });
		let finish = () => {};
		share.mockReturnValue(new Promise<undefined>((resolve) => (finish = () => resolve(undefined))));
		await openDialog();
		const pressed = button('Share link').element() as HTMLElement;
		pressed.click();
		pressed.click();
		expect(share).toHaveBeenCalledTimes(1);
		finish();
		await expect.element(button('Share link')).toBeEnabled();
	});
});

describe('where the device cannot share', () => {
	it.each([
		['it has no share menu', { shares: false }],
		['its share menu does not take a link', { shares: true, canShare: () => false }]
	])('copies the link and says so when %s', async (_, what) => {
		device(what);
		await openDialog();
		expect(actions()).toEqual(['Copy link']);
		await expect.element(dialog().getByRole('status')).toHaveTextContent('');
		await button('Copy link').click();
		expect(writeText.mock.calls).toEqual([[LINK]]);
		expect(share).not.toHaveBeenCalled();
		await expect.element(dialog().getByRole('status')).toHaveTextContent('Link copied.');
	});

	it('says how to copy by hand when copying fails', async () => {
		device({ shares: false });
		writeText.mockRejectedValue(new Error('denied'));
		await openDialog();
		await button('Copy link').click();
		await expect
			.element(dialog().getByRole('alert'))
			.toHaveTextContent("Couldn't copy. Select the link and copy it by hand.");
		await expect.element(dialog().getByRole('status')).toHaveTextContent('');
	});
});

describe("the dialog's code", () => {
	it('loads after the button shows, and a press waits for it', async () => {
		device({ shares: true });
		let arrive = () => {};
		const late = new Promise<typeof dialogCode>((resolve) => (arrive = () => resolve(dialogCode)));
		await render(ShareProfile, { code: CODE, load: () => late });
		await expect.element(opener()).toBeVisible();
		await opener().click();
		expect(dialog().elements()).toHaveLength(0);
		arrive();
		await expect.element(dialog()).toBeVisible();
	});

	it('says so on a press when it did not load, not before, and tries again', async () => {
		device({ shares: true });
		const error = vi.spyOn(toast, 'error');
		let online = false;
		const flaky = vi.fn(() => (online ? load() : Promise.reject(new TypeError('Failed to fetch'))));
		await render(ShareProfile, { code: CODE, load: flaky });
		await vi.waitFor(() => expect(flaky).toHaveBeenCalledTimes(1));
		expect(error).not.toHaveBeenCalled();
		await opener().click();
		await vi.waitFor(() =>
			expect(error).toHaveBeenCalledWith("Share profile didn't load.", expect.anything())
		);
		expect(dialog().elements()).toHaveLength(0);
		online = true;
		await opener().click();
		await expect.element(dialog()).toBeVisible();
	});
});
