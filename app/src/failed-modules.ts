import type { Page, Request } from '@playwright/test';

/**
 * Prints each module that a component test's page can't load, with the test file and the reason.
 * Chromium says only "Failed to fetch dynamically imported module", and names the module that was
 * asked for, also when one that it imports is the one that failed (frontend#1024). It only prints:
 * it changes no answer and fails no test.
 *
 * A module that loads but has a syntax error isn't here. `net::ERR_ABORTED` can be harmless: the
 * browser also gives up on a module that is still on its way when its test file ends.
 */
export function reportFailedModules(page: Page, print: (line: string) => void = console.error) {
	// A refused request gets an answer and then fails too. The answer has the reason.
	const reported = new WeakSet<Request>();
	const report = (request: Request, reason: string) => {
		if (reported.has(request)) return;
		// Only Vite's own modules, not a script from elsewhere, such as the feedback form's.
		if (request.resourceType() !== 'script' || !sameOrigin(request.url(), page.url())) return;
		reported.add(request);
		print(`[failed module] ${request.url()}: ${reason} (in ${testFileOf(request)})`);
	};
	page.on('requestfailed', (request) => {
		report(request, request.failure()?.errorText ?? 'no reason given');
	});
	page.on('response', (response) => {
		const type = response.headers()['content-type'] ?? 'no content type';
		if (response.status() >= 400) report(response.request(), `status ${response.status()}`);
		// Chromium refuses a module that comes as a page, such as a server's fallback page.
		else if (response.status() === 200 && !type.includes('javascript')) {
			report(response.request(), `not a script but ${type}`);
		}
	});
}

const sameOrigin = (a: string, b: string) => URL.parse(a)?.origin === URL.parse(b)?.origin;

/** The test file whose frame asked. The frame can be gone by now. */
function testFileOf(request: Request): string {
	try {
		return URL.parse(request.frame().url())?.searchParams.get('iframeId') ?? 'no test file';
	} catch {
		return 'a frame that is gone';
	}
}
