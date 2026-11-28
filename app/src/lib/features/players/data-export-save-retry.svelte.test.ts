import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import DataExportDownload from './data-export-download.svelte';

// The backend spends the key once it answers 200. A save that fails after that must be tried
// again from the text already downloaded, never by sending the spent key again.
describe('DataExportDownload: a save that fails after the download', () => {
	it('saves again from the kept text, without a second download call', async () => {
		const FILE = '{"format_version":"1"}';
		const downloadDataExport = vi.fn(async () => FILE);
		const saveDataExport = vi
			.fn<(text: string) => void>()
			.mockImplementationOnce(() => {
				throw new Error('blocked');
			})
			.mockImplementation(() => {});
		const screen = await render(DataExportDownload, {
			key: 'k3y',
			deps: { downloadDataExport, saveDataExport }
		});
		await screen.getByRole('button', { name: 'Download your data' }).click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent("We couldn't save the file. Try again.");

		await screen.getByRole('button', { name: 'Download your data' }).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Your data is saved' }))
			.toBeVisible();
		expect(saveDataExport).toHaveBeenCalledTimes(2);
		expect(saveDataExport).toHaveBeenNthCalledWith(2, FILE);
		expect(downloadDataExport).toHaveBeenCalledTimes(1);
	});
});
