/**
 * The "Check your details" view (issue #448): details kept from sign-up that verifying did not
 * use, because the password changed first, are shown read-only for the player to confirm or
 * change (backend ADR 0094). Every name and place here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import OwnCodeGate from './own-code-gate.svelte';
import type { SignupDetails } from './types.js';

const children = createRawSnippet((code: () => PlayerCode) => ({
	render: () => `<p data-testid="own">${code()}</p>`
}));

const WAITING: SignupDetails = {
	firstName: 'Odile',
	lastName: 'Varnum',
	birthYear: 1988,
	birthMonth: 3,
	genderDivision: 'womens',
	city: 'Larchmere',
	region: 'Fennmoor',
	estimatedRating: null
};

const INTRO =
	"You gave these details when you signed up. Check that they are yours before we create your player profile. We ask when, for example, your password changed before you confirmed your email. You can't change your name, birth month and year or gender later.";

let load: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
	myCode.reset();
	load = vi.spyOn(myCode, 'load').mockResolvedValue();
	myCode.status = 'confirm-details';
	myCode.signupDetails = { ...WAITING };
	await page.viewport(1024, 768);
});

afterEach(() => {
	load.mockRestore();
	vi.restoreAllMocks();
});

/** Each term and its value, in order. */
function rows(): [string, string][] {
	const terms = page.getByRole('term').elements();
	return terms.map((term) => [
		term.textContent?.trim() ?? '',
		term.nextElementSibling?.textContent?.trim() ?? ''
	]);
}

describe('OwnCodeGate with details to check', () => {
	it('shows the details read-only, with the place, and both buttons', async () => {
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Check your details' }))
			.toBeVisible();
		await expect.element(page.getByText(INTRO)).toBeVisible();
		expect(rows()).toEqual([
			['Name', 'Odile Varnum'],
			['Birth month and year', 'March 1988'],
			['Gender', 'Woman'],
			['Where you play', 'Larchmere, Fennmoor']
		]);
		await expect.element(page.getByRole('button', { name: 'These are my details' })).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Change details' })).toBeVisible();
		await expect.element(page.getByRole('textbox')).not.toBeInTheDocument();
	});

	it('leaves out where you play when no city or region was given', async () => {
		myCode.signupDetails = { ...WAITING, genderDivision: 'mens', city: '', region: '' };
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect.element(page.getByText('Gender')).toBeVisible();
		expect(rows()).toEqual([
			['Name', 'Odile Varnum'],
			['Birth month and year', 'March 1988'],
			['Gender', 'Man']
		]);
	});

	it('shows the estimate that waits, last', async () => {
		myCode.signupDetails = { ...WAITING, estimatedRating: '3.50' };
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect.element(page.getByText('Your estimated rating')).toBeVisible();
		expect(rows().at(-1)).toEqual(['Your estimated rating', '3.50']);
	});

	it('starts the form with the estimate that waits, and sends it with the rest', async () => {
		const submit = vi.spyOn(myCode, 'submitDetails').mockResolvedValue();
		myCode.signupDetails = { ...WAITING, estimatedRating: '3.50' };
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await page.getByRole('button', { name: 'Change details' }).click();
		await expect
			.element(page.getByLabelText('What is your estimated rating? (optional)'))
			.toHaveValue('3.50');
		await page.getByRole('button', { name: 'Save and show my code' }).click();
		expect(submit).toHaveBeenCalledWith(expect.objectContaining({ estimated_rating: '3.50' }));
	});

	it('shows only the region when no city was given', async () => {
		myCode.signupDetails = { ...WAITING, city: '' };
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect.element(page.getByText('Where you play')).toBeVisible();
		expect(rows().at(-1)).toEqual(['Where you play', 'Fennmoor']);
	});

	it('confirms through myCode, and is busy until it answers', async () => {
		let release: () => void = () => {};
		const confirm = vi.spyOn(myCode, 'confirmDetails').mockImplementation(() => {
			myCode.sending = true;
			return new Promise<void>((resolve) => {
				release = () => {
					myCode.sending = false;
					resolve();
				};
			});
		});
		await render(OwnCodeGate, { children, signedOut: 'x' });
		const button = page.getByRole('button', { name: 'These are my details' });
		await button.click();
		await expect
			.element(page.getByRole('button', { name: 'Saving…' }))
			.toHaveAttribute('aria-busy', 'true');
		const change = page.getByRole('button', { name: 'Change details' });
		await expect.element(change).toHaveAttribute('aria-disabled', 'true');
		// A click while busy, as Enter would send it, does nothing.
		(page.getByRole('button', { name: 'Saving…' }).element() as HTMLElement).click();
		(change.element() as HTMLElement).click();
		expect(confirm).toHaveBeenCalledTimes(1);
		expect(myCode.status).toBe('confirm-details');
		release();
		await expect.element(button).toHaveAttribute('aria-busy', 'false');
	});

	it('is busy in a new view while a send from another view is in flight', async () => {
		myCode.sending = true;
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect
			.element(page.getByRole('button', { name: 'Saving…' }))
			.toHaveAttribute('aria-busy', 'true');
		await expect
			.element(page.getByRole('button', { name: 'Change details' }))
			.toHaveAttribute('aria-disabled', 'true');
	});

	it('keeps the form busy while a send from another view is in flight', async () => {
		const submit = vi.spyOn(myCode, 'submitDetails').mockResolvedValue();
		myCode.status = 'needs-details';
		myCode.sending = true;
		await render(OwnCodeGate, { children, signedOut: 'x' });
		const button = page.getByRole('button', { name: 'Saving…' });
		await expect.element(button).toHaveAttribute('aria-busy', 'true');
		(button.element() as HTMLElement).click();
		expect(submit).not.toHaveBeenCalled();
	});

	it('shows why a confirm failed below the buttons', async () => {
		myCode.detailProblem = 'Something went wrong on our side. Wait a moment, then try again.';
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Something went wrong on our side. Wait a moment, then try again.');
	});

	it('opens the form filled in with the details on Change details, focused on its first field', async () => {
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await page.getByRole('button', { name: 'Change details' }).click();
		await expect
			.element(page.getByRole('heading', { name: 'Finish your player profile' }))
			.toBeVisible();
		await expect
			.element(
				page.getByText("Correct anything that isn't yours. You can't change these details later.")
			)
			.toBeVisible();
		await expect.element(page.getByLabelText('Month')).toHaveValue('3');
		await expect.element(page.getByLabelText('Year')).toHaveValue('1988');
		await expect.element(page.getByRole('radio', { name: 'Woman' })).toBeChecked();
		await expect.element(page.getByLabelText('First name')).toHaveValue('Odile');
		await expect.element(page.getByLabelText('Last name')).toHaveValue('Varnum');
		await expect.element(page.getByLabelText('Month')).toHaveFocus();
	});

	it('sends the edited values from the filled-in form, never {}', async () => {
		const submit = vi.spyOn(myCode, 'submitDetails').mockResolvedValue();
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await page.getByRole('button', { name: 'Change details' }).click();
		await page.getByLabelText('First name').fill('Wren');
		await page.getByRole('button', { name: 'Save and show my code' }).click();
		expect(submit).toHaveBeenCalledWith({
			birth_month: 3,
			birth_year: 1988,
			gender_division: 'womens',
			first_name: 'Wren',
			last_name: 'Varnum'
		});
	});

	it('works by keyboard: Tab reaches both buttons in order, Enter uses them', async () => {
		const confirm = vi.spyOn(myCode, 'confirmDetails').mockResolvedValue();
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect.element(page.getByText(INTRO)).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		await expect.element(page.getByRole('button', { name: 'These are my details' })).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(confirm).toHaveBeenCalledTimes(1);
		await userEvent.tab();
		await expect.element(page.getByRole('button', { name: 'Change details' })).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByLabelText('Month')).toHaveFocus();
	});

	it('fits 320px wide with no sideways scroll', async () => {
		await page.viewport(320, 640);
		myCode.signupDetails = {
			...WAITING,
			firstName: 'Maximiliana',
			lastName: 'Featherstonehaugh-Underwood'
		};
		await render(OwnCodeGate, { children, signedOut: 'x' });
		await expect.element(page.getByRole('button', { name: 'Change details' })).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
		for (const name of ['These are my details', 'Change details']) {
			const box = page.getByRole('button', { name }).element().getBoundingClientRect();
			expect(box.right).toBeLessThanOrEqual(320);
		}
	});
});
