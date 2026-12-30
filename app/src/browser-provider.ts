import type { Frame, Page } from '@playwright/test';
import { PlaywrightBrowserProvider, playwright } from '@vitest/browser-playwright';
import { reportFailedModules } from './failed-modules.ts';

/**
 * Vitest's Playwright provider, with two changes. Vitest finds a test file's frame by its name, and
 * every file's frame has the same name. On a busy machine a file's first command could get the last
 * file's frame, or none, and fail with "Frame was detached". This one goes by the test file in the
 * frame's address, or asks the iframe in the page for its frame, as vitest-dev/vitest#11876 and
 * #11928 suggest. Drop that change once Vitest does it itself.
 *
 * In watch mode, a rerun of the same file can still get its own old frame on a busy machine, as with
 * Vitest's own lookup.
 *
 * The other change prints each module that a page can't load (`failed-modules.ts`).
 */
class FrameFromIframeProvider extends PlaywrightBrowserProvider {
	override pages = new WatchedPages();

	override getCommandsContext(sessionId: string) {
		const context = super.getCommandsContext(sessionId);
		const { page } = context;
		// Vitest copies this context into one that also holds the path of the test file, and calls
		// `frame` on that, so the path is on `this`.
		context.frame = async function (this: { testPath?: string }) {
			// Most often Playwright knows the frame already, by the file in its address. Asking the page
			// takes two round trips, which are slow on a busy machine.
			const known = this.testPath ? page.frames().filter(isFrameOf(this.testPath)) : [];
			if (known.length === 1) return known[0];
			const iframe = await page.locator('[data-vitest="true"]').elementHandle();
			try {
				const frame = await iframe?.contentFrame();
				if (!frame) throw new Error('The test iframe has no frame.');
				return frame;
			} finally {
				await iframe?.dispose();
			}
		};
		return context;
	}
}

/** Vitest's open pages. It puts each one here before the page opens an address. */
class WatchedPages extends Map<string, Page> {
	override set(sessionId: string, page: Page) {
		if (this.get(sessionId) !== page) reportFailedModules(page);
		return super.set(sessionId, page);
	}
}

/** Whether a frame runs the test file at `path`. The last file's frame can still be listed. */
const isFrameOf = (path: string) => (frame: Frame) =>
	URL.parse(frame.url())?.searchParams.get('iframeId') === path;

/** The provider for the `browser` test project in `vite.config.ts`. */
export function browserProvider(): ReturnType<typeof playwright> {
	return {
		...playwright(),
		providerFactory: (project) => new FrameFromIframeProvider(project, {})
	};
}
