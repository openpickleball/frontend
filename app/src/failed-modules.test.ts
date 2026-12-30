import { EventEmitter } from 'node:events';
import type { Page } from '@playwright/test';
import type { TestProject } from 'vitest/node';
import { describe, expect, it, vi } from 'vitest';
import type { PlaywrightBrowserProvider } from '@vitest/browser-playwright';
import { browserProvider } from './browser-provider.js';
import { reportFailedModules } from './failed-modules.js';

// The next time a test file can't be imported, the log has to name the module that failed and the
// reason, because Chromium names only the one that was asked for (frontend#1024).

const FILE = '/app/src/routes/root-layout.svelte.test.ts';
const MODULE = 'http://localhost:23315/src/lib/ui/button/button.svelte';

const fakePage = () =>
	Object.assign(new EventEmitter(), { url: () => 'http://localhost:23315/__vitest_test__/' });

function request({ url = MODULE, type = 'script', gone = false, failure = '' } = {}) {
	return {
		url: () => url,
		resourceType: () => type,
		failure: () => (failure ? { errorText: failure } : null),
		frame: () => {
			if (gone) throw new Error('Frame is gone');
			return { url: () => `http://localhost:23315/?iframeId=${encodeURIComponent(FILE)}` };
		}
	};
}
const answer = (status: number, type = 'text/javascript', of = request()) => ({
	status: () => status,
	headers: () => ({ 'content-type': type }),
	request: () => of
});

function printed(event: 'requestfailed' | 'response', what: object): string[] {
	const page = fakePage();
	const lines: string[] = [];
	reportFailedModules(page as unknown as Page, (line) => lines.push(line));
	page.emit(event, what);
	return lines;
}

describe('a module that fails to load', () => {
	it('is named with the reason and the test file when the request fails', () => {
		expect(printed('requestfailed', request({ failure: 'net::ERR_CONNECTION_RESET' }))).toEqual([
			`[failed module] ${MODULE}: net::ERR_CONNECTION_RESET (in ${FILE})`
		]);
	});

	it.each([
		['an error status', answer(504), 'status 504'],
		['a page in its place', answer(200, 'text/html'), 'not a script but text/html']
	])('is named when the answer is %s', (_, response, reason) => {
		expect(printed('response', response)).toEqual([
			`[failed module] ${MODULE}: ${reason} (in ${FILE})`
		]);
	});

	it('is named once when the browser also gives up on a refused request', () => {
		const page = fakePage();
		const lines: string[] = [];
		reportFailedModules(page as unknown as Page, (line) => lines.push(line));
		const refused = request({ failure: 'net::ERR_ABORTED' });
		page.emit('response', answer(504, '', refused));
		page.emit('requestfailed', refused);
		expect(lines).toEqual([`[failed module] ${MODULE}: status 504 (in ${FILE})`]);
	});

	it('is named also when its frame is gone', () => {
		expect(printed('requestfailed', request({ failure: 'net::ERR_ABORTED', gone: true }))).toEqual([
			`[failed module] ${MODULE}: net::ERR_ABORTED (in a frame that is gone)`
		]);
	});
});

describe('nothing is printed', () => {
	it.each([
		['a module that loads', 'response', answer(200)],
		['a module the browser has already', 'response', answer(304, '')],
		['a picture that is missing', 'response', answer(404, '', request({ type: 'image' }))],
		[
			"another site's script",
			'requestfailed',
			request({ url: 'https://example.com/embed.js', failure: 'net::ERR_ABORTED' })
		]
	] as const)('for %s', (_, event, what) => {
		expect(printed(event, what)).toEqual([]);
	});
});

it('watches each page of the browser provider from before it opens an address', () => {
	const project = {
		config: { browser: { name: 'chromium' } },
		browser: { registerCommand: () => {} }
	} as unknown as TestProject;
	const provider = browserProvider().providerFactory(project) as PlaywrightBrowserProvider;
	const page = fakePage();
	const print = vi.spyOn(console, 'error').mockImplementation(() => {});
	provider.pages.set('session', page as unknown as Page);
	page.emit('response', answer(504));
	expect(print).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(`${MODULE}: status 504`));
	print.mockRestore();
});
