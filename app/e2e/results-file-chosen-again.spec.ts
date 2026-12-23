import { writeFile } from 'node:fs/promises';
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures';
import { MANAGER_EMAIL, PLAYERS } from '../src/lib/mocks/fixtures';
import { signInWithCode } from './helpers';

// An organizer fixes a results file on disk and chooses the same path again. Chromium then fires
// `cancel` and no `change`, though the box holds the fresh file. `setInputFiles` would hide that,
// because it sends its own `change`, so these tests choose the file through the browser's protocol.
// Runs against PUBLIC_API_MOCK=all.

const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const row = (name: string) =>
	`S,RALLY,,2026-10-10,${name},${code('kit')},,,Bea Example,${code('bea')},,,11,7,,,,,,,,`;
const GOOD = [HEADER, row('Fixed Example')].join('\n');
const FIRST = [HEADER, row('First Example')].join('\n');

const check = (page: Page) => page.getByRole('button', { name: 'Check the file' });

/** Opens the Event, and gives what writes the file and what chooses it. */
async function open(page: Page, info: TestInfo) {
	// Days after the Event, so its results are still in time.
	await page.clock.setFixedTime(new Date('2026-10-20T12:00:00Z'));
	await signInWithCode(page, MANAGER_EMAIL);
	await page.goto('/organizer/events/E-SEED-0002');
	await expect(page.getByLabel('CSV file')).toBeVisible();
	const path = info.outputPath('scores.csv');
	const browser = await page.context().newCDPSession(page);
	return {
		write: (text: string) => writeFile(path, text),
		choose: async () => {
			const { root } = await browser.send('DOM.getDocument');
			const { nodeId } = await browser.send('DOM.querySelector', {
				nodeId: root.nodeId,
				selector: '#upload-file'
			});
			await browser.send('DOM.setFileInputFiles', { files: [path], nodeId });
		}
	};
}

test.skip(({ browserName }) => browserName !== 'chromium', "uses Chromium's own protocol");

test('a file fixed after a failed check is read again when it is chosen again', async ({
	page
}, info) => {
	const file = await open(page, info);
	await file.write('wrong,header\na,b');
	await file.choose();
	await check(page).click();
	await expect(page.getByText("The header row doesn't match the CSV format.")).toBeVisible();

	await file.write(GOOD);
	await file.choose();
	await check(page).click();
	await expect(page.getByText('Fixed Example')).toBeVisible();
});

test('a file changed before the first check is read again when it is chosen again', async ({
	page
}, info) => {
	const file = await open(page, info);
	await file.write(FIRST);
	await file.choose();
	await file.write(`${GOOD}\n`);
	await file.choose();
	await check(page).click();
	await expect(page.getByText('Fixed Example')).toBeVisible();
});

test('an answer about the file from before it was chosen again is dropped', async ({
	page
}, info) => {
	const file = await open(page, info);
	await file.write(FIRST);
	await file.choose();
	await page.evaluate(() => {
		const send = window.fetch;
		window.fetch = async (...args) => {
			const answer = await send(...args);
			const { url } = args[0] instanceof Request ? args[0] : { url: String(args[0]) };
			if (url.endsWith('/preview')) {
				await new Promise<void>((resolve) => Object.assign(window, { letItLand: resolve }));
			}
			return answer;
		};
	});
	await check(page).click();
	await page.waitForFunction(() => 'letItLand' in window);
	await file.write(GOOD);
	await file.choose();
	await page.evaluate(() => (window as unknown as { letItLand: () => void }).letItLand());
	await expect(page.getByText(/^You changed the file or an option/)).toBeVisible();
	await expect(page.getByText('First Example')).toHaveCount(0);
});
