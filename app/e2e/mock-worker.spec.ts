import { expect, test } from './fixtures';

// The mock worker stays registered when its last page closes (`keepRegistered` in vite.config.ts,
// frontend#889). MSW's own worker unregisters itself then. On a busy machine that landed after the
// next page had started, and Settings had no Notifications section.
test('the mock worker stays registered after its last page closes', async ({ page }) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
	const registered = await page.evaluate(async () => {
		const worker = navigator.serviceWorker;
		// What MSW sends as a page closes. The worker answers once it has dealt with it.
		const closed = new Promise<void>((resolve) =>
			worker.addEventListener('message', (event) => {
				if ((event.data as { type?: string } | null)?.type === 'CLIENT_CLOSED') resolve();
			})
		);
		worker.controller!.postMessage('CLIENT_CLOSE');
		await closed;
		return (await worker.getRegistration('/')) !== undefined;
	});
	expect(registered).toBe(true);
});
