/**
 * When the account changes on this device, the Event page kept the old account's
 * Event and its upload form (the chosen file and the ticked 13 or older box), so the next
 * account could upload them. A lookup that answered for the old account left the page loading
 * for good. The page must clear the Event and the form, and look the Event up again for the
 * account now signed in once its memberships are known.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import EventPage from './event-page.svelte';

const requests: string[] = [];
/** While set, the Event list answers only once it resolves. */
let hold: Promise<void> | null = null;

const fakeFetch: typeof fetch = async (input, init) => {
	const request = new Request(input, init);
	const url = new URL(request.url);
	requests.push(`${request.method} ${url.pathname}`);
	const event = {
		code: 'E-SEED-0002',
		name: 'Larkspur Fall Classic',
		kind: 'tournament',
		organizer: 'G-K7MQ-2RD4',
		club: null,
		start_date: '2026-10-10',
		end_date: '2026-10-11'
	};
	if (url.pathname === '/api/v1/organizer/events' && hold) await hold;
	const body = url.pathname === '/api/v1/organizer/events' ? { items: [event], count: 1 } : {};
	return new Response(JSON.stringify(body), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
};

vi.mock('#lib/api/index.js', async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>();
	const createApi = actual.createApi as (options: {
		fetch: typeof fetch;
		getCookies: () => string;
	}) => unknown;
	return {
		...actual,
		api: createApi({ fetch: (input, init) => fakeFetch(input, init), getCookies: () => '' })
	};
});
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const MEMBER: OrganizerMembership = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

function signInAs(email: string) {
	session.apply({ status: 'signed_in', email });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
}

beforeEach(() => {
	requests.length = 0;
	hold = null;
	signInAs('manager@example.com');
});
afterEach(() => session.reset());

const eventReads = () => requests.filter((r) => r.startsWith('GET /api/v1/organizer/events'));
const heading = () => page.getByRole('heading', { level: 1 });
const box = () => page.getByRole('checkbox', { name: 'Every player in this file is 13 or older.' });

async function fillForm() {
	await page
		.getByLabelText('CSV file')
		.upload(new File(['matchType,scoreType\nS,RALLY'], 'results.csv', { type: 'text/csv' }));
	await box().click();
	await expect.element(box()).toBeChecked();
}

describe('EventPage when the account changes', () => {
	it("clears the old account's Event and form, then looks the Event up for the new one", async () => {
		await render(EventPage, { code: 'E-SEED-0002' });
		await expect.element(heading()).toHaveTextContent('Larkspur Fall Classic');
		await fillForm();

		session.apply({ status: 'signed_in', email: 'other-manager@example.com' });
		await expect.element(heading()).not.toHaveTextContent('Larkspur Fall Classic');
		await expect.element(box()).not.toBeInTheDocument();
		// Nothing is read for the new account before its memberships are known.
		expect(eventReads()).toHaveLength(1);

		session.organizers = [MEMBER];
		await expect.element(heading()).toHaveTextContent('Larkspur Fall Classic');
		expect(eventReads()).toHaveLength(2);
		await expect.element(box()).not.toBeChecked();
		const file = page.getByLabelText('CSV file').element() as HTMLInputElement;
		expect(file.files?.length ?? 0).toBe(0);
	});

	it('clears the Event and the form on a sign-out', async () => {
		await render(EventPage, { code: 'E-SEED-0002' });
		await expect.element(heading()).toHaveTextContent('Larkspur Fall Classic');
		await fillForm();
		session.apply({ status: 'signed_out' });
		await expect.element(heading()).not.toHaveTextContent('Larkspur Fall Classic');
		await expect.element(box()).not.toBeInTheDocument();
	});

	it('does not stay loading when the lookup answers for the old account', async () => {
		let release: () => void = () => undefined;
		hold = new Promise((resolve) => (release = resolve));
		await render(EventPage, { code: 'E-SEED-0002' });
		await vi.waitFor(() => expect(eventReads()).toHaveLength(1));
		signInAs('other-manager@example.com');
		release();
		hold = null;
		await expect.element(heading()).toHaveTextContent('Larkspur Fall Classic');
		expect(eventReads()).toHaveLength(2);
	});
});
