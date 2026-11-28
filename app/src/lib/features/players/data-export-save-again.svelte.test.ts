import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import DataExportDownload from './data-export-download.svelte';
import { REVOKE_AFTER_MS } from './data-export.js';

// Some browsers ask before saving (a share sheet, an "always ask" setting), so the file may not
// appear even though the page says it is saved. The key is spent, so Save again must use the
// downloaded text, and the object URL must outlive a slow answer to that question.
describe('DataExportDownload: Save again', () => {
	it('saves the same text again without a second download call', async () => {
		const FILE = '{"format_version":"1"}';
		const downloadDataExport = vi.fn(async () => FILE);
		const saveDataExport = vi.fn<(text: string) => void>();
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: { downloadDataExport, saveDataExport }
		});
		await screen.getByRole('button', { name: 'Download your data' }).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Your data is saved' }))
			.toBeVisible();
		await expect
			.element(screen.getByText(/If the file didn't appear, press Save again\./))
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Copy of your data' }))
			.toHaveAttribute('href', '/profile/data');

		await screen.getByRole('button', { name: 'Save again' }).click();
		await vi.waitFor(() => expect(saveDataExport).toHaveBeenCalledTimes(2));
		expect(saveDataExport).toHaveBeenNthCalledWith(2, FILE);
		expect(downloadDataExport).toHaveBeenCalledTimes(1);
	});

	it('keeps the object URL for 40 seconds, as FileSaver.js does', () => {
		expect(REVOKE_AFTER_MS).toBe(40_000);
	});
});
