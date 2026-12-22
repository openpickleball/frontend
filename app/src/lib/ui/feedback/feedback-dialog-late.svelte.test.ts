import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import FeedbackDialogLate from './feedback-dialog-late.svelte';

afterEach(() => vi.restoreAllMocks());

describe('the feedback dialog, loaded late', () => {
	it('loads nothing until it opens', async () => {
		const load = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
		await render(FeedbackDialogLate, { load });
		expect(load).not.toHaveBeenCalled();
	});

	it('says so when its code did not load, and opens on the next try', async () => {
		const error = vi.spyOn(toast, 'error');
		const load = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
		const screen = await render(FeedbackDialogLate, { load, open: true });
		await vi.waitFor(() =>
			expect(error).toHaveBeenCalledWith("The feedback form didn't load.", expect.anything())
		);
		await screen.rerender({ open: false });
		await screen.rerender({ open: true });
		await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
	});
});
