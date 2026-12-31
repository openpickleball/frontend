/** Sharing a text and a link, or copying where the share menu is missing or failed. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShareOrCopy } from './share-or-copy.svelte.js';

const DATA = { text: 'A made-up text', url: 'https://app.openpb.org/made-up' };
const share = vi.fn(async (data: ShareData) => void data);
const writeText = vi.fn(async (text: string) => void text);

const set = (name: string, value: unknown) =>
	Object.defineProperty(navigator, name, { configurable: true, value });

beforeEach(() => {
	share.mockReset().mockResolvedValue(undefined);
	writeText.mockReset().mockResolvedValue(undefined);
	set('share', share);
	set('canShare', undefined);
	set('clipboard', { writeText });
});
afterEach(() => {
	for (const name of ['share', 'canShare', 'clipboard']) Reflect.deleteProperty(navigator, name);
});

const made = () =>
	new ShareOrCopy({
		data: () => DATA,
		copied: ({ url }) => url,
		menuFailed: 'No menu.',
		copyFailed: 'No copy.'
	});

it('shares, and copies only what it is told to once the menu failed', async () => {
	const button = made();
	await button.press();
	expect(share.mock.calls).toEqual([[DATA]]);
	expect([button.sharing, button.copied, button.menuFailed, button.problem]).toEqual([
		false,
		false,
		false,
		null
	]);

	share.mockRejectedValueOnce(new DOMException('Not allowed', 'NotAllowedError'));
	await button.press();
	expect([button.menuFailed, button.problem]).toEqual([true, 'No menu.']);
	expect(writeText).not.toHaveBeenCalled();

	await button.press();
	expect(share).toHaveBeenCalledTimes(2);
	expect(writeText.mock.calls).toEqual([[DATA.url]]);
	expect([button.copied, button.problem]).toEqual([true, null]);
});

it('gives the text to copy by hand when a copy fails', async () => {
	set('share', undefined);
	writeText.mockRejectedValueOnce(new Error('denied'));
	const button = made();
	await button.press();
	expect([button.copied, button.problem, button.byHand]).toEqual([false, 'No copy.', DATA.url]);
	await button.press();
	expect([button.copied, button.problem, button.byHand]).toEqual([true, null, null]);
});
