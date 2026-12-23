import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { reauthPrompt, requestReauth } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import * as prompt from './reauth-prompt.svelte';
import ReauthPromptLate from './reauth-prompt-late.svelte';

const gone = () => Promise.reject(new TypeError('Failed to fetch'));

afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
	vi.restoreAllMocks();
});

describe('ReauthPrompt, loaded late', () => {
	it('loads nothing for a player who is not signed in, and loads once they are', async () => {
		const load = vi.fn(async () => prompt);
		await render(ReauthPromptLate, { load });
		expect(load).not.toHaveBeenCalled();
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
	});

	it('opens with focus on its field when a call asks before the code is here', async () => {
		let arrive: (loaded: typeof prompt) => void = () => {};
		const load = () => new Promise<typeof prompt>((resolve) => (arrive = resolve));
		const screen = await render(ReauthPromptLate, { load });
		void requestReauth(['password']);
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		await new Promise((resolve) => setTimeout(resolve));
		expect(screen.getByRole('dialog').query()).toBeNull();
		arrive(prompt);
		await expect.element(screen.getByLabelText('Password', { exact: true })).toHaveFocus();
	});

	it('tries again when the background load failed', async () => {
		const load = vi.fn(async () => prompt).mockImplementationOnce(gone);
		const screen = await render(ReauthPromptLate, { load });
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
		void requestReauth(['password']);
		await expect.element(screen.getByRole('dialog', { name: "Confirm it's you" })).toBeVisible();
	});

	it('ends the call and says why when the code never loads', async () => {
		const error = vi.spyOn(toast, 'error');
		await render(ReauthPromptLate, { load: gone });
		expect(await requestReauth(['password'])).toBe(false);
		expect(reauthPrompt.request).toBeNull();
		expect(error).toHaveBeenCalledWith(
			"We couldn't open the step that confirms it's you.",
			expect.objectContaining({ description: expect.stringContaining('Nothing was changed.') })
		);
	});
});
