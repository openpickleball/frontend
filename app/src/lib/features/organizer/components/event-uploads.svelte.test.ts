/** The Uploads section of the Event page (plan `uploaded-matches`, criterion 1). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { LEAGUE, signInMember } from '../event-match-testing.js';
import * as services from '../services.js';
import { uploadSummary } from '../upload-testing.js';
import { formatWhen } from '../verification-format.js';
import EventUploads from './event-uploads.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listEventUploads: vi.fn()
}));
const list = vi.mocked(services.listEventUploads);

beforeEach(() => {
	vi.resetAllMocks();
	signInMember();
});
afterEach(() => session.reset());

const section = () => page.getByRole('region', { name: 'Uploads' });
const rows = () => section().getByRole('list').getByRole('link');
const open = () => render(EventUploads, { event: LEAGUE });

describe('EventUploads', () => {
	it('shows when each file was uploaded and its counts, and opens the upload', async () => {
		const upload = uploadSummary({ recorded: 12, duplicates: 1, failed: 2 });
		list.mockResolvedValue({ items: [upload], count: 1 });
		await open();
		expect(list).toHaveBeenCalledWith(LEAGUE.code, 0);
		await expect
			.element(rows().first())
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}/uploads/${upload.code}`);
		await expect
			.element(rows().first())
			.toHaveAccessibleName(`${formatWhen(upload.createdAt)} 12 recorded, 1 duplicate, 2 failed`);
	});

	it('says in words when a file is still being checked, or failed as a whole', async () => {
		list.mockResolvedValue({
			items: [
				uploadSummary({ code: 'F-1', status: 'pending', duplicates: 2 }),
				uploadSummary({ code: 'F-2', status: 'failed', error: 'bad_header', recorded: 0 })
			],
			count: 2
		});
		await open();
		await expect
			.element(rows().nth(0))
			.toHaveAccessibleName(/Still being checked 2 recorded, 2 duplicates, 0 failed so far$/);
		await expect.element(rows().nth(1)).toHaveAccessibleName(/File failed/);
	});

	it('pages 20 at a time, and keeps focus in the section', async () => {
		const items = Array.from({ length: 20 }, (_, n) => uploadSummary({ code: `F-${n}` }));
		list.mockImplementation(async (_event, offset) =>
			offset === 0 ? { items, count: 21 } : { items: [uploadSummary()], count: 21 }
		);
		await open();
		await expect.element(section().getByText('1–20 of 21')).toBeVisible();
		await section().getByRole('button', { name: 'Older' }).click();
		await expect.element(section().getByText('21–21 of 21')).toHaveFocus();
		expect(list).toHaveBeenLastCalledWith(LEAGUE.code, 20);
	});

	it('says it is loading, then that there are no uploads', async () => {
		let answer: (page: { items: []; count: number }) => void = () => undefined;
		list.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		await open();
		await expect.element(section().getByText('Loading uploads…')).toBeInTheDocument();
		answer({ items: [], count: 0 });
		await expect.element(section().getByText('No uploads yet')).toBeVisible();
	});

	it('offers the newest page when the page is past the end', async () => {
		const items = Array.from({ length: 20 }, (_, n) => uploadSummary({ code: `F-${n}` }));
		list
			.mockResolvedValueOnce({ items, count: 21 })
			.mockResolvedValueOnce({ items: [], count: 20 });
		await open();
		await section().getByRole('button', { name: 'Older' }).click();
		await expect.element(section().getByText('There are no uploads on this page')).toBeVisible();
		list.mockResolvedValue({ items, count: 20 });
		await section().getByRole('button', { name: 'Back to the newest' }).click();
		await expect.element(rows().first()).toBeVisible();
	});

	it('says when it failed, and tries again', async () => {
		list.mockRejectedValueOnce(
			new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} })
		);
		await open();
		await expect.element(section().getByText("The uploads didn't load.")).toBeVisible();
		list.mockResolvedValue({ items: [uploadSummary()], count: 1 });
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(rows().first()).toBeVisible();
	});
});
