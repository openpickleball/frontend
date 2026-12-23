import { afterEach, describe, expect, it, vi } from 'vitest';
import { canShareData, openShareMenu } from './share.js';

const DATA = { text: 'Made up', url: 'https://example.com/' };

afterEach(() => vi.unstubAllGlobals());

describe('canShareData', () => {
	it.each([
		['there is no share menu', {}, false],
		['the share menu can not say what it takes', { share: () => {} }, true],
		['the share menu takes the data', { share: () => {}, canShare: () => true }, true],
		['the share menu refuses the data', { share: () => {}, canShare: () => false }, false]
	])('when %s', (_, navigator, expected) => {
		vi.stubGlobal('navigator', navigator);
		expect(canShareData(DATA)).toBe(expected);
	});

	it('asks about the data it is given', () => {
		const canShare = vi.fn(() => true);
		vi.stubGlobal('navigator', { share: () => {}, canShare });
		canShareData(DATA);
		expect(canShare).toHaveBeenCalledWith(DATA);
	});
});

describe('openShareMenu', () => {
	it('gives the share menu the data', async () => {
		const share = vi.fn(async () => {});
		vi.stubGlobal('navigator', { share });
		expect(await openShareMenu(DATA)).toBe(true);
		expect(share).toHaveBeenCalledWith(DATA);
	});

	it('does not call closing it a failure', async () => {
		const share = async () => Promise.reject(new DOMException('Share canceled', 'AbortError'));
		vi.stubGlobal('navigator', { share });
		expect(await openShareMenu(DATA)).toBe(true);
	});

	it('says when it failed', async () => {
		const share = async () => Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
		vi.stubGlobal('navigator', { share });
		expect(await openShareMenu(DATA)).toBe(false);
	});
});
