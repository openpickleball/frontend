/**
 * For tests only. What the invite does (frontend#899), the same for the standard button and the
 * Simple one. A made-up OPEN Code.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from '#lib/features/players/index.js';

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const LINK = `https://app.openpb.org/players/${CODE}`;
const TEXT =
	"Join me on OPEN, the free, open-source pickleball rating system. Create an account and we can record our matches together. Today every rating is a pilot rating, and it can change. All accounts and matches will be erased before OPEN's pilot opens, so you'll need to sign up again then.";

export function inviteCases(Offer: Component) {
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
		myCode.status = 'ready';
		myCode.code = CODE;
	});
	afterEach(async () => {
		await cleanup();
		myCode.reset();
		for (const name of ['share', 'canShare', 'clipboard']) Reflect.deleteProperty(navigator, name);
	});

	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const invite = () => button('Invite them to OPEN');
	const status = () => page.getByTestId('invite-status');
	const alerts = () => page.getByRole('alert').elements();

	describe('where the device can share', () => {
		it("shares the message and the link to the player's profile", async () => {
			device({ shares: true, canShare: () => true });
			await render(Offer);
			await invite().click();
			expect(share.mock.calls).toEqual([[{ text: TEXT, url: LINK }]]);
			expect(writeText).not.toHaveBeenCalled();
		});

		it("links to Create account while the player's code is not known", async () => {
			myCode.reset();
			device({ shares: true });
			await render(Offer);
			await invite().click();
			expect(share.mock.calls[0][0].url).toBe('https://app.openpb.org/account/signup');
		});

		it('reads the code when it is pressed', async () => {
			myCode.reset();
			device({ shares: true });
			await render(Offer);
			myCode.code = CODE;
			await invite().click();
			expect(share.mock.calls[0][0].url).toBe(LINK);
		});

		it('says nothing when the player closes the share menu', async () => {
			device({ shares: true });
			share.mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
			await render(Offer);
			await invite().click();
			await vi.waitFor(() => expect(share).toHaveBeenCalledTimes(1));
			await expect.element(invite()).toBeEnabled();
			await expect.element(status()).toBeEmptyDOMElement();
			expect(alerts()).toHaveLength(0);
		});

		it('offers the copy in its place when the share menu fails', async () => {
			device({ shares: true });
			share.mockRejectedValue(new DOMException('Not allowed', 'NotAllowedError'));
			await render(Offer);
			await invite().click();
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent("We couldn't open the share menu. Copy the invite instead.");
			await expect.element(button('Copy the invite')).toHaveFocus();
			expect(writeText).not.toHaveBeenCalled();
			await button('Copy the invite').click();
			expect(writeText.mock.calls).toEqual([[`${TEXT}\n${LINK}`]]);
			await expect
				.element(status())
				.toHaveTextContent('Invite copied. Paste it in a message to them.');
			expect(alerts()).toHaveLength(0);
			expect(share).toHaveBeenCalledTimes(1);
		});

		it('opens one share menu at a time', async () => {
			device({ shares: true });
			let finish = () => {};
			share.mockReturnValue(new Promise<undefined>((done) => (finish = () => done(undefined))));
			await render(Offer);
			const pressed = invite().element() as HTMLElement;
			pressed.click();
			pressed.click();
			expect(share).toHaveBeenCalledTimes(1);
			finish();
			await expect.element(invite()).toBeEnabled();
			pressed.click();
			expect(share).toHaveBeenCalledTimes(2);
		});
	});

	describe('where the device cannot share', () => {
		it.each([
			['it has no share menu', { shares: false }],
			['its share menu does not take the invite', { shares: true, canShare: () => false }]
		])('copies the message and the link at once when %s', async (_, what) => {
			device(what);
			await render(Offer);
			await expect.element(status()).toBeEmptyDOMElement();
			await invite().click();
			expect(writeText.mock.calls).toEqual([[`${TEXT}\n${LINK}`]]);
			expect(share).not.toHaveBeenCalled();
			await expect
				.element(status())
				.toHaveTextContent('Invite copied. Paste it in a message to them.');
			await expect.element(invite()).toHaveFocus();
		});

		it('shows the invite to copy by hand when copying fails, until a copy works', async () => {
			device({ shares: false });
			writeText.mockRejectedValueOnce(new Error('denied'));
			await render(Offer);
			await invite().click();
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent("Couldn't copy. Select the invite and copy it by hand.");
			const byHand = page.getByTestId('invite-text');
			await expect.element(byHand).toHaveTextContent(`${TEXT} ${LINK}`);
			await expect.element(status()).toBeEmptyDOMElement();
			await invite().click();
			await expect
				.element(status())
				.toHaveTextContent('Invite copied. Paste it in a message to them.');
			expect(alerts()).toHaveLength(0);
			expect(byHand.elements()).toHaveLength(0);
		});
	});
}
