/**
 * Get help in Simple view (frontend#763): the help address, Write an email and Copy, then three
 * common questions. The reliability words come from the app's constants, never copies.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { LEVEL_MEANINGS, RATING_TERMS } from '#lib/features/players/index.js';
import { DEMONSTRATION_TEXT } from '#lib/ui/demonstration-badge/index.js';
import { HELP_EMAIL, HELP_LINKS } from '#lib/ui/help.js';
import { LEVEL_LABELS } from '#lib/ui/reliability-meter/index.js';
import SimpleHelp from './simple-help.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

afterEach(() => {
	vi.restoreAllMocks();
});

const open = () => render(SimpleHelp, { copyText: async () => {} });
const text = (element: Element | null | undefined) =>
	element?.textContent?.replace(/\s+/g, ' ').trim();
const filled = () =>
	[...document.querySelectorAll('a, button')]
		.filter((el) => el.classList.contains('bg-secondary'))
		.map((el) => el.textContent?.trim());

/** The paragraphs between an h3 and the next heading. */
function answer(question: string): string[] {
	const heading = [...document.querySelectorAll('h3')].find((h) => text(h) === question);
	const lines: string[] = [];
	for (let next = heading?.nextElementSibling; next && !/^H[1-3]$/.test(next.tagName);) {
		lines.push(...[...next.querySelectorAll('p')].map((p) => text(p) ?? ''));
		if (next.tagName === 'P') lines.push(text(next) ?? '');
		next = next.nextElementSibling;
	}
	return lines;
}

describe('Get help in Simple view', () => {
	it('shows the help address in large text under its line, with the h1 Get help', async () => {
		await open();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Get help', exact: true }))
			.toBeVisible();
		const line = page.getByText('Write to the OPEN team at this email address:', { exact: true });
		await expect.element(line).toBeVisible();
		const address = page.getByText(HELP_EMAIL, { exact: true });
		await expect.element(address).toHaveClass('text-3xl');
		expect(line.element().nextElementSibling).toBe(address.element());
	});

	it('writes an email with the player help subject, and has Copy, with only the email filled', async () => {
		await open();
		const player = HELP_LINKS.find((link) => link.subject === 'Player help')!;
		const write = page.getByRole('link', { name: 'Write an email to OPEN', exact: true });
		await expect.element(write).toHaveAttribute('href', player.href);
		expect(player.href).toBe(`mailto:${HELP_EMAIL}?subject=Player%20help`);
		await expect
			.element(page.getByRole('button', { name: 'Copy the email address', exact: true }))
			.toBeVisible();
		expect(filled()).toEqual(['Write an email to OPEN']);
	});

	it('has a Common questions h2, then three questions as h3s, in order', async () => {
		await open();
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Common questions', exact: true }))
			.toBeVisible();
		expect([...document.querySelectorAll('h3')].map(text)).toEqual([
			'How do I go back to the standard view?',
			'Why does my rating say Demonstration?',
			'What do New, Building and Reliable mean?'
		]);
	});

	it('says how to go back, then has the Use the standard view button', async () => {
		await open();
		expect(answer('How do I go back to the standard view?')).toEqual([
			'Choose Use the standard view, here or at the bottom of Home. Nothing you saved changes. You can turn Simple view on again in Settings.'
		]);
		const back = page.getByRole('button', { name: 'Use the standard view', exact: true });
		await expect.element(back).toBeVisible();
		const heading = page.getByRole('heading', { level: 3, name: /^What do New/ }).element();
		expect(
			back.element().compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('explains Demonstration with the badge sentence, word for word', async () => {
		await open();
		expect(answer('Why does my rating say Demonstration?')).toEqual([
			`No OPEN rating is live yet. ${DEMONSTRATION_TEXT}`
		]);
	});

	it('explains each reliability level with its meter and its sentence, in order', async () => {
		await open();
		const lines = answer('What do New, Building and Reliable mean?');
		expect(lines[0]).toBe(
			'They say how settled a rating is, and how much varied play it rests on.'
		);
		expect(lines.slice(1)).toEqual([
			LEVEL_MEANINGS.new,
			LEVEL_MEANINGS.building,
			LEVEL_MEANINGS.reliable
		]);
		const meters = page.getByRole('img', { name: /^Reliability: / }).elements();
		expect(meters.map((meter) => meter.getAttribute('aria-label'))).toEqual([
			`Reliability: ${LEVEL_LABELS.new}`,
			`Reliability: ${LEVEL_LABELS.building}`,
			`Reliability: ${LEVEL_LABELS.reliable}`
		]);
	});

	it('keeps the reliability intro in step with the ratings popover', async () => {
		await open();
		const [first] = RATING_TERMS.reliability.text.split('. ');
		const intro = answer('What do New, Building and Reliable mean?')[0];
		expect(intro).toBe(`They say ${first[0].toLowerCase()}${first.slice(1)}.`);
	});
});
