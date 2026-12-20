import type { BrowserContext, Page } from '@playwright/test';
import type { TestProject } from 'vitest/node';
import { describe, expect, it, vi } from 'vitest';
import { PlaywrightBrowserProvider } from '@vitest/browser-playwright';
import { browserProvider } from './browser-provider.js';

// Every test file's frame has the same name, so a page's frame list can still hold the last file's
// frame when the next file sends its first command (vitest-dev/vitest#11876).
const LAST_FILE = { name: 'the last file' };
const THIS_FILE = { name: 'this file' };

const project = {
	config: { browser: { name: 'chromium' } },
	browser: { registerCommand: () => {} }
} as unknown as TestProject;

/** A page that still lists the last file's frame, with `inIframe` in its one iframe element. */
function commandsOn(inIframe: object | null) {
	const dispose = vi.fn(async () => {});
	const locator = vi.fn(() => ({
		elementHandle: async () => ({ contentFrame: async () => inIframe, dispose })
	}));
	const page = { frame: () => LAST_FILE, locator, on: () => {} } as unknown as Page;
	const context = {} as BrowserContext;
	const provider = browserProvider().providerFactory(project) as PlaywrightBrowserProvider;
	provider.pages.set('session', page);
	provider.contexts.set('session', context);
	return { commands: provider.getCommandsContext('session'), page, context, locator, dispose };
}

describe('the browser provider', () => {
	it("gives a command the frame in the page's iframe, not the last file's", async () => {
		const { commands, locator, dispose } = commandsOn(THIS_FILE);
		expect(await commands.frame()).toBe(THIS_FILE);
		expect(locator).toHaveBeenCalledWith('[data-vitest="true"]');
		expect(dispose).toHaveBeenCalledOnce();
	});

	it('says so when the iframe has no frame', async () => {
		const { commands, dispose } = commandsOn(null);
		await expect(commands.frame()).rejects.toThrow('The test iframe has no frame');
		expect(dispose).toHaveBeenCalledOnce();
	});

	it('keeps the rest of what Vitest gives a command', () => {
		const { commands, page, context } = commandsOn(THIS_FILE);
		expect(commands.page).toBe(page);
		expect(commands.context).toBe(context);
	});

	it("keeps Vitest's own provider and its browser prewarm", () => {
		const option = browserProvider();
		expect(option.name).toBe('playwright');
		expect(option.prewarm).toBeTypeOf('function');
		expect(option.providerFactory(project)).toBeInstanceOf(PlaywrightBrowserProvider);
	});
});
