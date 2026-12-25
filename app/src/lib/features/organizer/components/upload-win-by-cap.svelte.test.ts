/**
 * "Win by and score cap" on the results upload (frontend#956): the row in the form, its errors, what
 * Cancel keeps, and the rules the review shows. The services are stubbed. Made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { CHOOSE_FILE } from '../copy.js';
import { csvOf, line, previewOf } from '../review-testing.js';
import * as services from '../services.js';
import { EVENT } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	previewResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const preview = vi.mocked(services.previewResultsFile);

const NOTE =
	'Both apply to every match in the file. Matches played under other rules need a file of their own.';
const BAD_CAP = 'Enter a score cap above the game target, or none.';

const fileInput = () => page.getByLabelText('CSV file');
const row = () => page.getByText('Win by and score cap', { exact: true });
const cap = () => page.getByLabelText('Score cap (optional)');
const winBy = (value: '1' | '2') => page.getByRole('radio', { name: value, exact: true });
const winByGroup = () =>
	page.getByRole('group', { name: 'Win by', exact: true }).getByRole('radiogroup');
const target = (value: string) => page.getByRole('radio', { name: value, exact: true });
const submit = () => page.getByRole('button', { name: 'Check the file' });
const review = () => page.getByRole('region', { name: 'Check your matches' });
const choose = () =>
	fileInput().upload(new File([csvOf(line())], 'results.csv', { type: 'text/csv' }));
const refuse = (fields: Record<string, string[]>) =>
	preview.mockRejectedValueOnce(
		new AppError({
			kind: 'validation',
			status: 422,
			code: 'validation_error',
			message: 'x',
			fields
		})
	);
/** The review's and the report's facts, as "term: value". */
const facts = () =>
	[...review().element().querySelectorAll('dl > div')].map((item) =>
		[...item.children].map((part) => part.textContent.trim()).join(': ')
	);

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

describe('the row', () => {
	it('is closed right after the game target, with win by 2 and no cap', async () => {
		await render(UploadFormView, { event: EVENT });
		await expect.element(row()).toBeVisible();
		await expect.element(cap()).not.toBeVisible();
		await expect.element(page.getByText(NOTE)).not.toBeVisible();
		const order = [
			target('21').element(),
			row().element(),
			page.getByLabelText('Location (optional)').element()
		];
		for (const [before, after] of [order.slice(0, 2), order.slice(1)]) {
			expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		}
		await row().click();
		await expect.element(winBy('2')).toBeChecked();
		await expect.element(cap()).toHaveValue('');
	});

	it('says that both apply to the whole file, and describes both controls with it', async () => {
		await render(UploadFormView, { event: EVENT });
		await row().click();
		await expect.element(page.getByText(NOTE)).toBeVisible();
		await expect.element(winByGroup()).toHaveAccessibleDescription(NOTE);
		await expect.element(cap()).toHaveAccessibleDescription(new RegExp(`^${NOTE}`));
	});

	it('sends what was picked there', async () => {
		preview.mockResolvedValue(previewOf({}));
		await render(UploadFormView, { event: EVENT });
		await choose();
		await row().click();
		await winBy('1').click();
		await cap().fill('15');
		await submit().click();
		await expect.element(review()).toBeVisible();
		expect(preview.mock.calls[0][1]).toMatchObject({ winBy: 1, scoreCap: 15 });
	});
});

describe('a cap that is not above the game target', () => {
	it('opens a closed row, shows the error on the field and takes focus there', async () => {
		await render(UploadFormView, { event: EVENT });
		await choose();
		await row().click();
		await cap().fill('15');
		await row().click();
		await expect.element(cap()).not.toBeVisible();
		await target('15').click();
		await submit().click();
		await expect.element(page.getByText(BAD_CAP)).toBeVisible();
		await expect.element(cap()).toHaveFocus();
		await expect.element(cap()).toHaveAttribute('aria-invalid', 'true');
		await expect.element(cap()).toHaveAccessibleDescription(new RegExp(BAD_CAP));
		expect(preview).not.toHaveBeenCalled();
		// The row can't hide the error.
		await row().click();
		await expect.element(cap()).toBeVisible();
	});

	it('loses its error once the game target changes', async () => {
		await render(UploadFormView, { event: EVENT });
		await choose();
		await target('15').click();
		await row().click();
		await cap().fill('15');
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText(BAD_CAP)).toBeVisible();
		await expect.element(cap()).toHaveFocus();
		await target('11').click();
		await expect.element(page.getByText(BAD_CAP)).not.toBeInTheDocument();
		await expect.element(cap()).toBeVisible();
	});

	it('shows beside a missing file, which takes the focus', async () => {
		await render(UploadFormView, { event: EVENT });
		await row().click();
		await cap().fill('11');
		await submit().click();
		await expect.element(page.getByText(CHOOSE_FILE)).toBeVisible();
		await expect.element(page.getByText(BAD_CAP)).toBeVisible();
		await expect.element(fileInput()).toHaveFocus();
	});
});

describe("the backend's refusal", () => {
	it('of the win by opens the row and focuses the chosen margin, until it changes', async () => {
		refuse({ 'form.win_by': ['Input should be 1 or 2'] });
		await render(UploadFormView, { event: EVENT });
		await choose();
		await submit().click();
		await expect.element(page.getByText('Input should be 1 or 2')).toBeVisible();
		await expect.element(winBy('2')).toHaveFocus();
		await expect.element(winByGroup()).toHaveAttribute('aria-invalid', 'true');
		await winBy('1').click();
		await expect.element(page.getByText('Input should be 1 or 2')).not.toBeInTheDocument();
	});

	it('of the cap opens the row and focuses the field, until it changes', async () => {
		const message = 'The score cap must be above the game target.';
		refuse({ 'form.score_cap': [message] });
		await render(UploadFormView, { event: EVENT });
		await choose();
		await submit().click();
		await expect.element(page.getByText(message)).toBeVisible();
		await expect.element(cap()).toHaveFocus();
		await cap().fill('15');
		await expect.element(page.getByText(message)).not.toBeInTheDocument();
	});
});

describe('the review', () => {
	async function checked() {
		preview.mockResolvedValue(previewOf({}));
		await render(UploadFormView, { event: EVENT });
		await choose();
	}

	it('shows the three rules, also when nobody changed them', async () => {
		await checked();
		await submit().click();
		await expect.element(review()).toBeVisible();
		expect(facts()).toEqual([
			'File: results.csv',
			'Game target: 11 points',
			'Win by: 2 points',
			'Score cap: None'
		]);
	});

	it('shows the rules of the file, which Cancel keeps in an open row', async () => {
		await checked();
		await row().click();
		await winBy('1').click();
		await cap().fill('15');
		await page.getByLabelText('Location (optional)').fill('Made-up Courts');
		await submit().click();
		await expect.element(review()).toBeVisible();
		expect(facts().slice(1)).toEqual([
			'Game target: 11 points',
			'Win by: 1 point',
			'Score cap: 15 points',
			'Location: Made-up Courts'
		]);
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(cap()).toBeVisible();
		await expect.element(cap()).toHaveValue('15');
		await expect.element(winBy('1')).toBeChecked();
	});

	it('leaves the row closed on Cancel when both settings are the usual', async () => {
		await checked();
		await submit().click();
		await expect.element(review()).toBeVisible();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(row()).toBeVisible();
		await expect.element(cap()).not.toBeVisible();
	});
});
