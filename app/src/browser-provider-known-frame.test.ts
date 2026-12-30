import type { Page } from '@playwright/test';
import type { TestProject } from 'vitest/node';
import { describe, expect, it, vi } from 'vitest';
import type { PlaywrightBrowserProvider } from '@vitest/browser-playwright';
import { browserProvider } from './browser-provider.js';

// Asking the page for its frame takes two round trips to the browser. On a busy machine each took
// up to 7 seconds at the end of a run. So the provider asks only when the frame that Playwright
// already knows for the test file is not there yet (frontend#629).

const project = {
	config: { browser: { name: 'chromium' } },
	browser: { registerCommand: () => {} }
} as unknown as TestProject;

const THIS_FILE = '/app/src/lib/ui/button [new].svelte.test.ts';
const frameOf = (file: string) => {
	const url = `http://localhost/?sessionId=s&iframeId=${encodeURIComponent(file)}`;
	return { url: () => url };
};
const TOP = { url: () => 'http://localhost/__vitest_test__/' };
const LAST = frameOf('/app/src/lib/ui/badge.svelte.test.ts');

/** A command of `THIS_FILE`, as Vitest makes it, on a page where Playwright knows `frames`. */
function commandWith(frames: object[]) {
	const asked = { name: 'the frame in the iframe' };
	const locator = vi.fn(() => ({
		elementHandle: async () => ({ contentFrame: async () => asked, dispose: async () => {} })
	}));
	const provider = browserProvider().providerFactory(project) as PlaywrightBrowserProvider;
	const page = { frames: () => frames, locator, frameLocator: () => ({}), on: () => {} };
	provider.pages.set('session', page as unknown as Page);
	const command = Object.assign({ testPath: THIS_FILE }, provider.getCommandsContext('session'));
	return { command, locator, asked };
}

describe('the frame Playwright already knows', () => {
	it('is used for its own test file, without asking the page', async () => {
		const mine = frameOf(THIS_FILE);
		const { command, locator } = commandWith([TOP, LAST, mine]);
		expect(await command.frame()).toBe(mine);
		expect(locator).not.toHaveBeenCalled();
	});

	it.each([
		["only the last file's frame is known", [TOP, LAST]],
		['the new frame has no address yet', [TOP, LAST, { url: () => '' }]],
		['the same file ran twice and both frames are known', [frameOf(THIS_FILE), frameOf(THIS_FILE)]]
	])('is not used when %s', async (_, frames) => {
		const { command, asked } = commandWith(frames);
		expect(await command.frame()).toBe(asked);
	});
});
