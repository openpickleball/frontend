/**
 * After a recording whose answer was lost, the next press can get a clear refusal. The page then
 * said only the refusal, and no longer that the matches may be recorded already.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { csvOf, line, previewOf } from '../review-testing.js';
import * as services from '../services.js';
import { EVENT } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const create = vi.mocked(services.createResultsFile);

const refusal = (status: number, code: string) =>
	new AppError({ kind: 'server', status, code, message: `Refused with ${status}.`, fields: {} });
const LOST = new AppError({
	kind: 'network',
	status: null,
	code: 'network_error',
	message: 'x',
	fields: {}
});

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
	vi.mocked(services.previewResultsFile).mockResolvedValue(previewOf({}));
});
afterEach(() => session.reset());

/** Records twice: the first answer is lost, the second is this one. */
async function recordTwice(second: AppError) {
	create.mockRejectedValueOnce(LOST).mockRejectedValueOnce(second);
	await render(UploadFormView, { event: EVENT });
	await page.getByLabelText('CSV file').upload(new File([csvOf(line())], 'results.csv'));
	await page.getByRole('button', { name: 'Check the file' }).click();
	const record = page.getByRole('button', { name: 'Record 1 match' });
	await record.click();
	await expect.element(page.getByRole('alert')).toBeVisible();
	await record.click();
	await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(2));
}
const alert = () => page.getByRole('alert');

it.each([
	[429, 'throttled'],
	[404, 'not_found'],
	[403, 'forbidden']
])('still says that it cannot tell beside a %i', async (status, code) => {
	await recordTwice(refusal(status, code));
	if (status === 429) await expect.element(alert()).toMatchTextContent('Refused with 429.');
	await expect.element(alert()).toMatchTextContent("We can't tell if your matches were recorded.");
	await expect.element(alert()).toMatchTextContent('look under Uploads');
	await expect.element(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
});

it('says so when the Event has closed too, and names no button that is gone', async () => {
	await recordTwice(refusal(409, 'change_window_closed'));
	await expect.element(page.getByRole('link', { name: 'Back to Organize' })).toBeVisible();
	await expect.element(alert()).toMatchTextContent("We can't tell if your matches were recorded.");
	await expect.element(alert()).toMatchTextContent('look under Uploads');
	expect(alert().element().textContent).not.toContain('Cancel');
});
