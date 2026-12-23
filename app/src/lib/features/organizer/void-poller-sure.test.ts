/** `sure` stayed true after the account left, though the void's state went with it. */
import { afterEach, expect, it } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { uploadVoid } from './upload-testing.js';
import { VoidPoller } from './void-poller.svelte.js';

let poller: VoidPoller;
afterEach(() => {
	poller.destroy();
	session.reset();
});

it('is not sure of the state once the account has left', async () => {
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	poller = new VoidPoller('F-MOCK-0001', { read: async () => uploadVoid() });
	expect(poller.sure).toBe(false);
	poller.start();
	await expect.poll(() => poller.sure).toBe(true);
	session.apply({ status: 'signed_out' });
	expect(poller.value).toBeNull();
	expect(poller.sure).toBe(false);
});
