/**
 * The add and the correction forms belong to one account and one address. One member takes over
 * from another in place, and the add page moves to another Event, without the page closing.
 */
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { OrganizerEvent } from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { forgetAnswers } from '../event-match-answers.js';
import { CHANGES_IN_TRIAL } from '../event-match-copy.js';
import {
	DURING,
	IN_TRIAL,
	LEAGUE,
	MEMBER,
	eventMatch,
	signInMember
} from '../event-match-testing.js';
import * as services from '../services.js';
import EventMatchAddPage from './event-match-add-page.svelte';
import EventMatchCorrectPage from './event-match-correct-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventMatch: vi.fn(),
	addEventMatch: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const OTHER = 'other-manager@example.com';
const MATCH = eventMatch();
/** What the second member gets for the same address: another score, and other dates. */
const OTHER_MATCH = eventMatch({ games: [{ number: 1, teamA: 11, teamB: 2 }], bestOf: 1 });
const OTHER_LEAGUE: OrganizerEvent = { ...LEAGUE, endDate: '2026-12-10' };
const SUMMER: OrganizerEvent = {
	...LEAGUE,
	code: 'E-TEST-0002',
	name: 'Larkspur Summer Ladder',
	startDate: '2026-06-01',
	endDate: '2026-06-30'
};

beforeEach(() => {
	vi.resetAllMocks();
	forgetAnswers();
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	signInMember();
	const isOther = () => session.email === OTHER;
	vi.mocked(services.findOrganizerEvent).mockImplementation(async (code) =>
		code === SUMMER.code ? SUMMER : isOther() ? OTHER_LEAGUE : LEAGUE
	);
	vi.mocked(services.findEventMatch).mockImplementation(async () =>
		isOther() ? OTHER_MATCH : MATCH
	);
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

/** The other member signs in, and the memberships come a moment later, as they do in the app. */
async function switchAccount(membership: OrganizerMembership) {
	session.apply({ status: 'signed_in', email: OTHER });
	await tick();
	session.organizers = [membership];
	session.mfaEnrolled = true;
}

const points = (game: number) =>
	page.getByRole('textbox', { name: `Game ${game}, second team's points` });
const save = () => page.getByRole('button', { name: 'Save the correction' });
const add = () => page.getByRole('button', { name: 'Add the match' });
const date = () => page.getByLabelText('Date played');

describe('another member signs in on the correction page', () => {
	const open = () => render(EventMatchCorrectPage, { code: LEAGUE.code, match: MATCH.code });

	it('builds the form from the match the new member gets', async () => {
		await open();
		await expect.element(points(1)).toHaveValue('7');
		await switchAccount(MEMBER);
		await expect.element(points(1)).toHaveValue('2');
		await expect.element(points(2)).not.toBeInTheDocument();
	});

	it('shows no form when the new member is in a trial', async () => {
		await open();
		await expect.element(save()).toBeVisible();
		await switchAccount(IN_TRIAL);
		await expect.element(page.getByText(CHANGES_IN_TRIAL)).toBeVisible();
		await expect.element(save()).not.toBeInTheDocument();
	});
});

describe('another member signs in on the add page', () => {
	const open = () => render(EventMatchAddPage, { code: LEAGUE.code });

	it('builds the form from the Event the new member gets', async () => {
		await open();
		await expect.element(date()).toHaveValue('2026-12-12');
		await switchAccount(MEMBER);
		await expect.element(date()).toHaveValue(OTHER_LEAGUE.endDate);
	});

	it('shows no form when the new member is in a trial', async () => {
		await open();
		await expect.element(add()).toBeVisible();
		await switchAccount(IN_TRIAL);
		await expect.element(page.getByText(CHANGES_IN_TRIAL)).toBeVisible();
		await expect.element(add()).not.toBeInTheDocument();
	});
});

it('drops the form when the add page moves to an Event that takes no matches', async () => {
	const screen = await render(EventMatchAddPage, { code: LEAGUE.code });
	await expect.element(add()).toBeVisible();
	await screen.rerender({ code: SUMMER.code });
	await expect.element(page.getByText(SUMMER.name)).toBeVisible();
	await expect.element(page.getByText(/ended more than 30 days ago/)).toBeVisible();
	await expect.element(add()).not.toBeInTheDocument();
});
