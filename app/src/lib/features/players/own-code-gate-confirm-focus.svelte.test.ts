/**
 * Review round 1, finding 5 (issue #448). When a confirm ends in the empty form (a `missing`
 * 422: the details went meanwhile), the focused button unmounts and focus is lost. It must move
 * to the form's first field, as Change details does. Made-up details.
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

beforeEach(() => {
	myCode.reset();
	vi.spyOn(myCode, 'load').mockResolvedValue();
	myCode.status = 'confirm-details';
	myCode.signupDetails = {
		firstName: 'Odile',
		lastName: 'Varnum',
		birthYear: 1988,
		birthMonth: 3,
		genderDivision: 'womens',
		city: '',
		region: '',
		estimatedRating: null
	};
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('OwnCodeGate when a confirm ends in the empty form', () => {
	it("moves focus to the form's first field", async () => {
		vi.spyOn(myCode, 'confirmDetails').mockImplementation(async () => {
			myCode.signupDetails = null;
			myCode.status = 'needs-details';
		});
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await page.getByRole('button', { name: 'These are my details' }).click();
		await expect
			.element(page.getByRole('heading', { name: 'Finish your player profile' }))
			.toBeVisible();
		await expect.element(page.getByLabelText('Month')).toHaveFocus();
	});
});
