import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import EventRecapLink from './event-recap-link.svelte';
import EventRecapPage from './event-recap.svelte';
import { EventRecapOffer, EventRecapView } from './recap-view.svelte.js';
import { eventOf, sparseEventOf } from './season-recap-testing.js';
import type { EventRecap, Sharer } from './types.js';

// The event recap page's body and the way in from a match (frontend#915). Made-up counts and names.

const PLAYER = 'P-AAAA-AAAA';
const EVENT = { code: 'E-AAAA-AAAA', name: 'Larkspur Winter League' };
const RILEY: Sharer = { name: 'Riley Marsh' };

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });

/** A view that answers with each of `answers` in turn, loaded with the first. */
async function loaded(...answers: (EventRecap | null | Error)[]): Promise<EventRecapView> {
	const view = new EventRecapView(async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	});
	await view.load(PLAYER, EVENT.code);
	return view;
}

const region = (name: string) => page.getByRole('region', { name, exact: true });
/** The words as they show, where a block starts a new one. */
const words = (element: Element) => (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim();

beforeEach(() => {
	document.body.style.margin = '0';
	document.body.style.width = '288px';
});

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
});

describe('the event recap', () => {
	it("shows the event's name and each figure as sent, and no rating", async () => {
		await render(EventRecapPage, { view: await loaded(eventOf()), sharer: RILEY });
		const section = region(EVENT.name);
		await expect.element(section).toMatchTextContent(/on hold matches are left out/);
		expect(section.getByRole('listitem').elements().map(words)).toEqual([
			'6 matches played',
			'2 days played',
			'3 wins in your best run',
			'3 of 5 close games won',
			'5 of 6 doubles matches with your most frequent partner'
		]);
		expect(page.getByRole('region').elements()).toHaveLength(1);
		expect(document.body.textContent).not.toMatch(/demonstration|rating|so far/i);
		expect(page.getByRole('button', { name: /^Share your/ }).elements()).toHaveLength(5);
	});

	it('has no share button for a player who may not share', async () => {
		await render(EventRecapPage, { view: await loaded(eventOf()) });
		await expect.element(region(EVENT.name)).toBeVisible();
		expect(page.getByRole('button', { name: /^Share your/ }).elements()).toHaveLength(0);
	});

	it('says what one match needs, with nothing to press', async () => {
		await render(EventRecapPage, { view: await loaded(sparseEventOf()), sharer: RILEY });
		const section = region(EVENT.name);
		await expect.element(section).toBeVisible();
		expect(words(page.getByTestId('chart-unlock').element())).toBe(
			'OPEN has 1 match for your recap of this event. A recap needs 2 matches.'
		);
		expect(section.getByRole('link').elements()).toHaveLength(0);
		expect(section.getByRole('button').elements()).toHaveLength(0);
	});

	it('says that there is none, with no Try again and nothing about whether the event exists', async () => {
		await render(EventRecapPage, { view: await loaded(null), sharer: RILEY });
		const section = region('Event recap');
		await expect.element(section).toBeVisible();
		expect(words(page.getByTestId('chart-unlock').element())).toBe(
			"There's no recap for this event. A recap counts your matches in the event. Pending, disputed, voided and on hold matches are left out."
		);
		expect(section.getByRole('button').elements()).toHaveLength(0);
		expect(section.getByRole('status').elements()).toHaveLength(0);
	});

	it('shows a loading line under the page name until the event is known', async () => {
		const view = new EventRecapView(() => new Promise(() => {}));
		await render(EventRecapPage, { view });
		void view.load(PLAYER, EVENT.code);
		await expect
			.element(region('Event recap').getByRole('status'))
			.toMatchTextContent('Loading your recap…');
	});

	it.each([
		['network', "You're offline.", eventOf(), EVENT.name],
		['server', "Your recap didn't load.", null, 'Event recap']
	] as const)(
		'says %s apart, and puts focus on the section after Try again',
		async (kind, title, answer, name) => {
			await render(EventRecapPage, { view: await loaded(failure(kind), answer) });
			const failed = region('Event recap');
			await expect.element(failed.getByText(title)).toBeVisible();
			(failed.getByRole('button', { name: 'Try again' }).element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await expect.element(failed.getByText(title)).not.toBeInTheDocument();
			await expect.poll(() => document.activeElement === region(name).element()).toBe(true);
		}
	);
});

describe('the way in on a match', () => {
	const link = (answer: () => Promise<EventRecap | null>) => {
		const asked: string[] = [];
		const offer = new EventRecapOffer((code) => {
			asked.push(code);
			return answer();
		});
		return { asked, props: { player: PLAYER, event: EVENT, offer } };
	};

	it('links to the recap of the event once it is ready, after one read', async () => {
		const { asked, props } = link(async () => eventOf());
		const screen = await render(EventRecapLink, props);
		const section = region('Event recap');
		await expect
			.element(section)
			.toMatchTextContent('Your matches at Larkspur Winter League, in numbers.');
		await expect
			.element(section.getByRole('link', { name: 'See your event recap' }))
			.toHaveAttribute('href', `/players/${PLAYER}/insights/recap/events/${EVENT.code}`);
		// Another copy of the same match, as after a read in the background.
		await screen.rerender({ ...props, event: { ...EVENT } });
		await expect.element(section).toBeVisible();
		expect(asked).toEqual([EVENT.code]);
	});

	it.each([
		['sparse', async () => sparseEventOf()],
		['missing', async () => null],
		['out', () => new Promise<null>(() => {})],
		['failed', () => Promise.reject(failure('server'))]
	])('shows nothing while the recap is %s', async (_, answer) => {
		const { asked, props } = link(answer);
		await render(EventRecapLink, props);
		await expect.poll(() => asked).toEqual([EVENT.code]);
		await new Promise((done) => setTimeout(done));
		expect(page.getByRole('region').elements()).toHaveLength(0);
	});

	it('drops the answer for the match before', async () => {
		const held: ((recap: EventRecap) => void)[] = [];
		const { props } = link(() => new Promise((resolve) => void held.push(resolve)));
		const screen = await render(EventRecapLink, props);
		await expect.poll(() => held.length).toBe(1);
		const next = { code: 'E-BBBB-BBBB', name: 'Made-up Open' };
		await screen.rerender({ ...props, event: next });
		await expect.poll(() => held.length).toBe(2);
		held[0](eventOf());
		await new Promise((done) => setTimeout(done));
		expect(page.getByRole('region').elements()).toHaveLength(0);
		held[1](eventOf({ event: next }));
		await expect.element(region('Event recap')).toMatchTextContent('Your matches at Made-up Open');
	});
});
