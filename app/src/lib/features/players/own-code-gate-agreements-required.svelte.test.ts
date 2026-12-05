/**
 * A player held for new agreement versions (backend ADR 0082) reads a pointer to the notice above
 * the page, never "verify your email" or a connection problem.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import OwnCodeGate from './own-code-gate.svelte';

const children = createRawSnippet((code: () => PlayerCode) => ({
	render: () => `<p>${code()}</p>`
}));

let load: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	myCode.reset();
	load = vi.spyOn(myCode, 'load').mockResolvedValue();
});

afterEach(() => load.mockRestore());

describe('OwnCodeGate when the account is held for agreements', () => {
	it('points to the notice, not the email or the connection', async () => {
		myCode.status = 'agreements-required';
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect
			.element(page.getByText('Accept the updated terms at the top of the page, then try again.'))
			.toBeVisible();
		expect(
			page.getByText(/verified|can't reach the server|Check your connection/).query()
		).toBeNull();
	});
});
