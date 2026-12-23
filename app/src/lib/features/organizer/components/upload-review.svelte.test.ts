/**
 * The review of a results file before it is recorded (plan `review-before-recording`): what each
 * tab, row and badge says, the bar, and what Record and Cancel do. The services are stubbed. Only
 * made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { goto } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { CHANGES_CLOSED } from '../event-match-copy.js';
import { MAYBE_RECORDED, NOTHING_TO_RECORD, NOT_LINED_UP } from '../review-copy.js';
import {
	DATE_ISSUE,
	HELD_WARNING,
	NAME_WARNING,
	REPEAT_ISSUE,
	csvOf,
	line,
	previewOf
} from '../review-testing.js';
import * as services from '../services.js';
import { EVENT, pendingFile } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const create = vi.mocked(services.createResultsFile);
const preview = vi.mocked(services.previewResultsFile);

const REPEAT = { result: 'duplicate' as const, issues: [REPEAT_ISSUE] };
const FAILED = { result: 'failed' as const, issues: [DATE_ISSUE] };

const review = () => page.getByRole('region', { name: 'Check your matches' });
const tab = (name: string) => page.getByRole('tab', { name, exact: true });
const table = () => page.getByRole('table');
const row = (number: number) => table().getByRole('row', { name: new RegExp(`^${number} `) });
const bar = () => page.getByRole('group', { name: 'Record or cancel' });
const button = (name: string | RegExp) => page.getByRole('button', { name });

/** Chooses a file with these lines and checks it, with this answer. */
async function open(lines: string[], answer: ReturnType<typeof previewOf>) {
	preview.mockResolvedValue(answer);
	const screen = await render(UploadFormView, { event: EVENT });
	await page.getByLabelText('CSV file').upload(new File([csvOf(...lines)], 'results.csv'));
	await page.getByRole('radio', { name: '15' }).click();
	await page.getByLabelText('Location (optional)').fill('Made-up Courts');
	await button('Check the file').click();
	await expect.element(review()).toBeVisible();
	return screen;
}

const mixed = () =>
	open(
		[
			line({ event: 'Final' }),
			line({ event: 'Round 1', scores: ['3', '11'] }),
			line({ event: 'Final', date: '10/10/2026', scores: ['11', 'x'] }),
			line({ event: 'Final' })
		],
		previewOf({ warnings: [NAME_WARNING, HELD_WARNING] }, {}, FAILED, REPEAT)
	);

const appError = (fields: Partial<ConstructorParameters<typeof AppError>[0]>) =>
	new AppError({ kind: 'server', status: 500, code: 'error', message: 'x', fields: {}, ...fields });

beforeEach(async () => {
	vi.resetAllMocks();
	vi.mocked(goto).mockResolvedValue();
	await page.viewport(412, 900);
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

describe('the review', () => {
	it('takes the place of the form, with focus, and says that nothing is recorded yet', async () => {
		await mixed();
		await expect.element(review()).toHaveFocus();
		await expect.element(page.getByLabelText('CSV file')).not.toBeInTheDocument();
		for (const text of ['Nothing is recorded yet.', 'results.csv', '15 points', 'Made-up Courts']) {
			await expect.element(review().getByText(text)).toBeVisible();
		}
	});

	it('has a tab per result with its count, and opens the matches that are ready', async () => {
		await mixed();
		const tabs = page.getByRole('tab').elements();
		expect(tabs.map((element) => element.textContent.trim())).toEqual([
			'Ready (2)',
			'Already recorded (1)',
			"Can't record (1)"
		]);
		await expect.element(tab('Ready (2)')).toHaveAttribute('aria-selected', 'true');
		await expect.element(row(2)).toBeVisible();
		expect(page.getByRole('table').elements()).toHaveLength(1);
	});

	it('shows both teams, the date, the score and every badge and warning of a row', async () => {
		await mixed();
		const values = (number: number) =>
			row(number)
				.getByRole('cell')
				.elements()
				.map((cell) => cell.textContent.replace(/\s+/g, ' ').trim());
		await expect.element(row(2)).toBeVisible();
		expect(values(2).slice(0, 4)).toEqual([
			'Row 2',
			'Winners Pat Example and Kit Example',
			'Losers Mo Example and Ash Example',
			'Date 10 Oct 2026'
		]);
		await expect.element(row(2)).toMatchTextContent('11-7, 11-5');
		await expect.element(row(2).getByText('Check name')).toBeVisible();
		await expect.element(row(2).getByText('Would be held')).toBeVisible();
		await expect.element(row(2).getByText('Ready')).not.toBeInTheDocument();
		await expect.element(table().getByText(/^Warning playerA1: This name/)).toBeVisible();
		await expect.element(table().getByText(/^Warning Whole row: This match may/)).toBeVisible();
		// The winners first.
		expect(values(3)[1]).toBe('Winners Mo Example and Ash Example');
		await expect.element(row(3)).toMatchTextContent('11-3');
		await expect.element(row(3).getByText('Ready')).toBeVisible();
		const heads = page.getByRole('rowheader').elements();
		expect(heads.map((head) => head.textContent.trim())).toEqual(['Final', 'Round 1']);
	});

	it("shows a row that can't be recorded as typed, with its reason and no winner", async () => {
		await mixed();
		await tab("Can't record (1)").click();
		await expect
			.element(row(4))
			.toMatchTextContent('Pat Example and Kit Example against Mo Example and Ash Example');
		await expect.element(row(4)).toMatchTextContent('10/10/2026');
		await expect.element(row(4)).toMatchTextContent('11-x');
		await expect.element(table().getByText('date: Enter the date as YYYY-MM-DD.')).toBeVisible();
		expect(table().element().textContent).not.toMatch(/winner|loser/i);
	});

	it('shows only the rows with a warning when asked', async () => {
		await mixed();
		await page.getByRole('switch', { name: 'Only rows with a warning (1)' }).click();
		await expect.element(row(3)).not.toBeInTheDocument();
		await expect.element(row(2)).toBeVisible();
		await tab('Already recorded (1)').click();
		await expect.element(page.getByRole('switch')).not.toBeInTheDocument();
	});

	it.each([
		['every row has a warning', [{ warnings: [NAME_WARNING] }]],
		['no row has one', [{}]]
	])('has no switch when %s', async (_, results) => {
		await open([line()], previewOf(...results));
		await expect.element(row(2)).toBeVisible();
		await expect.element(page.getByRole('switch')).not.toBeInTheDocument();
	});

	it('opens the rows with a problem when none is ready, and says when a tab is empty', async () => {
		await open([line(), line()], previewOf(REPEAT, FAILED));
		await expect.element(tab("Can't record (1)")).toHaveAttribute('aria-selected', 'true');
		await tab('Ready (0)').click();
		await expect.element(page.getByText('No row is ready to be recorded.')).toBeVisible();
		await expect.element(table()).not.toBeInTheDocument();
	});

	it('moves between the tabs with the arrow keys', async () => {
		await mixed();
		(tab('Ready (2)').element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.element(tab('Already recorded (1)')).toHaveFocus();
		await expect.element(row(5)).toBeVisible();
	});

	it('shows text of the file as text only', async () => {
		const markup = '<img src=x onerror=alert(1)>';
		await open([line({ event: markup, players: [[markup, '']] })], previewOf(FAILED));
		await expect.element(page.getByRole('rowheader', { name: markup })).toBeVisible();
		expect(review().element().querySelector('img')).toBeNull();
	});
});

describe('a review whose rows do not line up with the file', () => {
	it('shows no team, date or score, only row numbers with results and reasons', async () => {
		await open(
			[line({ event: 'Final' }), line()],
			previewOf({ warnings: [NAME_WARNING] }, { ...FAILED, row: 7 })
		);
		await expect.element(page.getByText(NOT_LINED_UP)).toBeVisible();
		await expect.element(table()).not.toBeInTheDocument();
		await expect.element(page.getByText('Row 2')).toBeVisible();
		await expect.element(page.getByText('Check name')).toBeVisible();
		await tab("Can't record (1)").click();
		await expect.element(page.getByText('Row 7')).toBeVisible();
		await expect.element(page.getByText('date: Enter the date as YYYY-MM-DD.')).toBeVisible();
		expect(review().element().textContent).not.toMatch(/Example|Final|Oct|11-/);
	});
});

describe('the bar', () => {
	it('says how many matches Record sends and how many rows are left out', async () => {
		await mixed();
		await expect.element(bar().getByText('2 rows will be left out.')).toBeVisible();
		await expect.element(bar().getByRole('button', { name: 'Record 2 matches' })).toBeVisible();
	});

	it('has no Record button with nothing to record', async () => {
		await open([line()], previewOf(REPEAT));
		await expect.element(bar().getByText(NOTHING_TO_RECORD)).toBeVisible();
		await expect.element(button(/Record/)).not.toBeInTheDocument();
		await expect.element(button('Cancel')).toBeVisible();
	});

	it('stays in view over a long table, and the page keeps focus clear of it', async () => {
		const lines = Array.from({ length: 60 }, () => line());
		const screen = await open(lines, previewOf(...lines.map(() => ({}))));
		window.scrollTo(0, 0);
		await vi.waitFor(() => {
			const { bottom, height } = bar().element().getBoundingClientRect();
			expect(Math.round(bottom)).toBe(900);
			const padding = getComputedStyle(document.documentElement).scrollPaddingBottom;
			expect(parseFloat(padding)).toBeCloseTo(height + 8, 0);
		});
		await screen.unmount();
		expect(getComputedStyle(document.documentElement).scrollPaddingBottom).toBe('auto');
		expect(document.documentElement.style.getPropertyValue('--review-bar-height')).toBe('');
	});

	it('scrolls with the page when it would cover more than a third of the window', async () => {
		await page.viewport(412, 220);
		const lines = Array.from({ length: 60 }, () => line());
		await open(lines, previewOf(...lines.map(() => ({}))));
		await vi.waitFor(() => expect(getComputedStyle(bar().element()).position).toBe('static'));
		expect(getComputedStyle(document.documentElement).scrollPaddingBottom).toBe('auto');
		await page.viewport(412, 900);
		await vi.waitFor(() => expect(getComputedStyle(bar().element()).position).toBe('sticky'));
	});
});

describe('Cancel', () => {
	it('sends nothing and goes back to the form, with no file and the options as they were', async () => {
		await mixed();
		await button('Cancel').click();
		const file = page.getByLabelText('CSV file');
		await expect.element(file).toHaveFocus();
		expect((file.element() as HTMLInputElement).files).toHaveLength(0);
		await expect.element(page.getByRole('radio', { name: '15' })).toBeChecked();
		await expect.element(page.getByLabelText('Location (optional)')).toHaveValue('Made-up Courts');
		await expect.element(review()).not.toBeInTheDocument();
		await button('Check the file').click();
		await expect.element(page.getByText('Choose a CSV file.')).toBeVisible();
		expect(preview).toHaveBeenCalledOnce();
		expect(create).not.toHaveBeenCalled();
	});

	it('does nothing while the recording is out', async () => {
		create.mockImplementation(() => new Promise(() => undefined));
		await mixed();
		await button('Record 2 matches').click();
		await expect.element(button('Cancel')).toHaveAttribute('aria-disabled', 'true');
		(button('Cancel').element() as HTMLElement).click();
		(button('Record 2 matches').element() as HTMLElement).click();
		await expect.element(review()).toBeVisible();
		expect(create).toHaveBeenCalledOnce();
	});
});

describe('Record', () => {
	it('keeps the review as it was when the two-factor prompt is cancelled', async () => {
		create.mockRejectedValue(new ReauthCancelled());
		await mixed();
		await tab("Can't record (1)").click();
		await button('Record 2 matches').click();
		await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
		await expect.element(button('Record 2 matches')).not.toHaveAttribute('aria-disabled', 'true');
		await expect.element(row(4)).toBeVisible();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(goto).not.toHaveBeenCalled();
	});

	it("says that it can't tell after a lost answer, with focus, and keeps both buttons", async () => {
		create.mockRejectedValue(appError({ kind: 'network', status: null, code: 'network' }));
		await mixed();
		await button('Record 2 matches').click();
		await expect.element(page.getByRole('alert')).toMatchTextContent(MAYBE_RECORDED);
		await expect.element(page.getByRole('alert')).toHaveFocus();
		await expect.element(button('Record 2 matches')).toBeVisible();
		await expect.element(button('Cancel')).toBeVisible();
	});

	it('goes away when the Event has closed, with the reason and a way out', async () => {
		create.mockRejectedValue(
			appError({ kind: 'conflict', status: 409, code: 'change_window_closed' })
		);
		await mixed();
		await button('Record 2 matches').click();
		await expect.element(page.getByRole('alert')).toMatchTextContent(CHANGES_CLOSED);
		await expect.element(button(/Record/)).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'Back to Organize' }))
			.toHaveAttribute('href', '/organizer');
	});

	it.each([
		[
			'the Event has closed',
			appError({ kind: 'conflict', status: 409, code: 'change_window_closed' })
		],
		['the answer that took the file could not be read', new services.UploadAccepted(null)]
	])('says nothing of rows left out once %s', async (_, error) => {
		create.mockRejectedValue(error);
		await mixed();
		await expect.element(bar()).toMatchTextContent('2 rows will be left out.');
		await button('Record 2 matches').click();
		await expect.element(bar().getByRole('link', { name: 'Back to Organize' })).toBeVisible();
		await expect.element(bar()).not.toMatchTextContent('left out');
	});

	it('goes back to the form when the report could not be opened, and never sends twice', async () => {
		create.mockResolvedValue(pendingFile());
		await mixed();
		await button('Record 2 matches').click();
		await expect.element(page.getByLabelText('CSV file')).toBeVisible();
		expect(goto).toHaveBeenCalledOnce();
		expect(create).toHaveBeenCalledOnce();
	});
});

describe('1000 rows', () => {
	it('draws them all, in their tab', async () => {
		const lines = Array.from({ length: 1000 }, () => line());
		await open(lines, previewOf(...lines.map(() => ({}))));
		await expect.element(button('Record 1000 matches')).toBeVisible();
		expect(table().element().querySelectorAll('tbody tr')).toHaveLength(1000);
	});
});
