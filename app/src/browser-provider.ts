import { PlaywrightBrowserProvider, playwright } from '@vitest/browser-playwright';

/**
 * Vitest's Playwright provider, with one change. Vitest finds a test file's frame by its name, and
 * every file's frame has the same name. On a busy machine a file's first command could get the last
 * file's frame, or none, and fail with "Frame was detached". This one asks the iframe in the page
 * for its frame instead, as vitest-dev/vitest#11876 and #11928 suggest. Drop this file once Vitest
 * does that itself.
 */
class FrameFromIframeProvider extends PlaywrightBrowserProvider {
	override getCommandsContext(sessionId: string) {
		const context = super.getCommandsContext(sessionId);
		const { page } = context;
		// Changed in place: `iframe` is a getter, which a copy would read once.
		context.frame = async () => {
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

/** The provider for the `browser` test project in `vite.config.ts`. */
export function browserProvider(): ReturnType<typeof playwright> {
	return {
		...playwright(),
		providerFactory: (project) => new FrameFromIframeProvider(project, {})
	};
}
