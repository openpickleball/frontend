import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import ShareCardDialog from './share-card-dialog.svelte';
import { milestoneCard } from './milestones.js';
import { comebacksCard } from './share-card.js';

// The share dialog's title with large text (frontend#918). "comebacks" is wider than the room
// beside Close there, and the line above it then ran under the button. A milestone's title is the
// longest (frontend#919).

afterEach(async () => {
	await cleanup();
	document.documentElement.style.fontSize = '';
	await page.viewport(414, 896);
});

const CARDS = [
	comebacksCard(
		{ state: 'ready', minimum: 5, needed: 0, won: 4, matchesCount: 5, share: 0.8 },
		'doubles'
	),
	milestoneCard({ kind: 'opponents', target: 50 })
].map((card) => ({ card, title: card.title }));

it.each(CARDS)(
	'keeps "$title" clear of Close at 320px and 200% text',
	async ({ card, title: words }) => {
		await page.viewport(320, 800);
		document.documentElement.style.fontSize = '200%';
		await render(ShareCardDialog, { card, name: null, open: true });
		const title = page.getByText(words, { exact: true });
		await expect.element(title).toBeVisible();
		const close = page.getByRole('button', { name: 'Close' }).element().getBoundingClientRect();
		const range = document.createRange();
		range.selectNodeContents(title.element());
		for (const line of range.getClientRects()) {
			const beside = line.bottom > close.top && line.top < close.bottom;
			if (beside) expect(line.right).toBeLessThanOrEqual(close.left);
			expect(line.right).toBeLessThanOrEqual(320);
		}
	}
);
