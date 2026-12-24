import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import MilestonesSection from './milestones.svelte';
import {
	EMPTY,
	FIRST_MATCH,
	MILESTONES,
	SPARSE,
	loadedMilestones,
	reached
} from './milestones-testing.js';
import { MilestonesView } from './milestones-view.svelte.js';
import { VIEWER_CODE } from './partner-stats-testing.js';
import { statsFailure } from './stats-testing.js';
import type { Milestones } from './types.js';

// "Milestones" on your own Insights (frontend#919), with made-up numbers and names.

const RILEY = { name: 'Riley Marsh' };
const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const section = () => page.getByRole('region', { name: 'Milestones' });
const latest = () => section().getByRole('group', { name: 'Latest' });
const next = () => section().getByRole('group', { name: 'Next' });
const rows = () => latest().getByRole('listitem');
const NOTE =
	'A milestone can change or go away when a match is voided or added later. Pending, disputed, voided and on hold matches are left out.';

const show = async (
	value: Parameters<typeof loadedMilestones>[0],
	sharer?: { name: string | null }
) => render(MilestonesSection, { view: await loadedMilestones(value), sharer });

/** The section after a failure, whose Try again gets `then`. */
async function failedOnce(then: () => Promise<Milestones | null>) {
	const fetch = vi.fn(then).mockRejectedValueOnce(statsFailure('server'));
	const view = new MilestonesView(fetch);
	await view.load(VIEWER_CODE);
	await render(MilestonesSection, { view });
	return fetch;
}

async function tryAgainByKeyboard() {
	(section().getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
	await userEvent.keyboard('{Enter}');
}

afterEach(async () => {
	await cleanup();
	document.querySelectorAll('[data-test-title]').forEach((node) => node.remove());
	document.documentElement.style.fontSize = '';
	await page.viewport(414, 896);
});

describe('Milestones', () => {
	it('shows the latest 3 in the order sent, then the closest next one, then the notes', async () => {
		await show(MILESTONES);
		await expect
			.element(section().getByRole('heading', { level: 2, name: 'Milestones' }))
			.toBeVisible();
		await expect
			.element(section().getByText('Singles and doubles are counted together.'))
			.toBeVisible();
		expect(rows().elements().map(text)).toEqual([
			'10 different opponents 8 Nov 2026',
			'3 wins in a row 30 Oct 2026',
			'5 different partners 20 Oct 2026'
		]);
		expect(text(next().element())).toBe('Next 5 wins in a row Your run now is 2 wins, 3 to go.');
		await expect.element(section().getByText(NOTE)).toBeVisible();
		expect(section().getByRole('link').elements()).toHaveLength(0);
	});

	it('shows the rest on Show all milestones, with focus on the 4th, by keyboard', async () => {
		await show(MILESTONES);
		const more = section().getByRole('button', { name: 'Show all milestones' });
		(more.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => rows().elements().length).toBe(5);
		await expect.poll(() => rows().elements()[3]?.contains(document.activeElement)).toBe(true);
		expect(text(rows().elements()[3])).toBe('10 matches 13 Oct 2026');
		await expect.element(more).not.toBeInTheDocument();
	});

	it('has no Show all with 3 milestones', async () => {
		await show({ ...MILESTONES, reached: MILESTONES.reached.slice(0, 3) });
		await expect.element(rows().first()).toBeVisible();
		expect(rows().elements()).toHaveLength(3);
		expect(section().getByRole('button').elements()).toHaveLength(0);
	});

	it('shows one milestone and the next one after the first match', async () => {
		await show(FIRST_MATCH);
		expect(rows().elements().map(text)).toEqual(['1 match 8 Nov 2026']);
		expect(text(next().element())).toBe('Next 3 wins in a row Your run now is 1 win, 2 to go.');
	});

	it('leaves Next out, with no word about it, once every last one is reached', async () => {
		await show({ ...MILESTONES, upcoming: [] });
		await expect.element(rows().first()).toBeVisible();
		await expect.element(next()).not.toBeInTheDocument();
		expect(section().element().textContent).not.toContain('to go');
	});

	it('says None yet with a next one and none reached', async () => {
		await show({ ...MILESTONES, reached: [] });
		expect(text(latest().element())).toBe('Latest None yet.');
		await expect.element(next()).toBeVisible();
	});

	it('shows no rating, no Demonstration label and no word of an award or a best run', async () => {
		const screen = await show(MILESTONES, RILEY);
		expect(screen.container.textContent).not.toMatch(
			/Demonstration|Reliability|rating|badge|achievement|level|point|best run/i
		);
	});

	it.each([
		['empty', EMPTY, 'Your first one shows here after 1 match that counts.'],
		['sparse', SPARSE, 'Play 2 more matches that count, and your first one shows here.']
	])('says what unlocks the first one when it is %s', async (_, answer, unlock) => {
		await show(answer, RILEY);
		await expect.element(section().getByText('No milestones yet.')).toBeVisible();
		await expect.element(section().getByText(unlock)).toBeVisible();
		expect(section().getByRole('group').elements()).toHaveLength(0);
		expect(section().getByRole('button').elements()).toHaveLength(0);
		expect(section().getByRole('link').elements()).toHaveLength(0);
	});

	it('says so while it loads', async () => {
		await show('loading');
		await expect
			.element(section().getByRole('status'))
			.toHaveTextContent('Loading your milestones…');
	});

	it.each([null, 'idle'])('is left out, with no word about why: %s', async (value) => {
		const screen =
			value === 'idle'
				? await render(MilestonesSection, { view: new MilestonesView() })
				: await show(null);
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('shows a failure, and puts focus on the section once Try again settles', async () => {
		const fetch = await failedOnce(async () => MILESTONES);
		await expect.element(section().getByText("Your milestones didn't load.")).toBeVisible();
		await tryAgainByKeyboard();
		await expect.element(rows().first()).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(section().element());
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('puts focus on the page title when Try again gets a 404', async () => {
		const title = document.createElement('h1');
		title.tabIndex = -1;
		title.dataset.testTitle = '';
		title.textContent = 'Tamsin Vale';
		document.body.prepend(title);
		await failedOnce(async () => null);
		await tryAgainByKeyboard();
		await expect.element(section()).not.toBeInTheDocument();
		await expect.poll(() => document.activeElement).toBe(title);
	});

	it('says when the player is offline', async () => {
		await show(statsFailure('network'));
		await expect
			.element(section().getByText(/Your milestones need a connection\. Check it/))
			.toBeVisible();
	});
});

describe('the share buttons', () => {
	const buttons = () => section().getByRole('button', { name: /^Share your milestone: / });

	it('are one for each milestone shown, never for the next one', async () => {
		await show(MILESTONES, RILEY);
		await expect.element(buttons().first()).toBeVisible();
		expect(
			buttons()
				.elements()
				.map((one) => one.getAttribute('aria-label'))
		).toEqual([
			'Share your milestone: 10 different opponents',
			'Share your milestone: 3 wins in a row',
			'Share your milestone: 5 different partners'
		]);
		await section().getByRole('button', { name: 'Show all milestones' }).click();
		await expect.poll(() => buttons().elements().length).toBe(5);
	});

	it('are not there without a sharer', async () => {
		await show(MILESTONES);
		await expect.element(rows().first()).toBeVisible();
		expect(buttons().elements()).toHaveLength(0);
	});

	it("open the row's own card, with the name off", async () => {
		await show(MILESTONES, RILEY);
		await buttons().nth(1).click();
		await expect
			.element(page.getByRole('dialog', { name: 'Share your milestone: 3 wins in a row' }))
			.toBeVisible();
		await expect
			.element(page.getByTestId('share-card'))
			.toHaveAccessibleName('Milestone. 3 wins in a row. openpb.org');
		await expect.element(page.getByRole('switch', { name: 'Show my name' })).not.toBeChecked();
	});

	it('are 44px and in one column, and the longest name fits at 320px and 200% text', async () => {
		await page.viewport(320, 800);
		document.documentElement.style.fontSize = '200%';
		await show(
			{ ...MILESTONES, reached: [reached('opponents', 1000), reached('matches', 1)] },
			RILEY
		);
		await expect.element(buttons().first()).toBeVisible();
		const boxes = buttons()
			.elements()
			.map((one) => one.getBoundingClientRect());
		for (const box of boxes) {
			expect(box.width).toBeGreaterThanOrEqual(44);
			expect(box.height).toBeGreaterThanOrEqual(44);
			expect(box.right).toBe(boxes[0].right);
		}
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
	});

	it('leaves room for the longest word on one line at 200% text on a 320px phone', async () => {
		// The page column there: 320px less the gutter on each side.
		await page.viewport(280, 800);
		document.documentElement.style.fontSize = '200%';
		await show(MILESTONES, RILEY);
		const name = latest().getByText('10 different opponents');
		await expect.element(name).toBeVisible();
		const words = name.element().firstChild!;
		const range = document.createRange();
		range.setStart(words, words.textContent!.indexOf('opponents'));
		range.setEnd(words, words.textContent!.indexOf('opponents') + 'opponents'.length);
		expect(range.getClientRects()).toHaveLength(1);
	});
});
