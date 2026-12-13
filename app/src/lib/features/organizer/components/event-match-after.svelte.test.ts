/** What the pages about an Event's matches show and say after a change was answered. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import type { EventMatch, Match, OrganizerEvent } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { forgetAnswers, keepMatch, keepRefusal } from '../event-match-answers.js';
import { CHANGES_IN_TRIAL, MATCH_IN_TRIAL } from '../event-match-copy.js';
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
import EventMatchPage from './event-match-page.svelte';
import EventMatches from './event-matches.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventMatch: vi.fn(),
	listEventMatches: vi.fn(),
	addEventMatch: vi.fn(),
	correctEventMatch: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const findEvent = vi.mocked(services.findOrganizerEvent);
const find = vi.mocked(services.findEventMatch);
const send = vi.mocked(services.addEventMatch);

const MATCH = eventMatch();
const CODE = MATCH.code;
const [tamsin, oren] = MATCH.teamA.players;
const [bea, kit] = MATCH.teamB.players;
const TRIAL = new AppError({
	kind: 'conflict',
	status: 409,
	code: 'organizer_trial',
	message: 'x',
	fields: {}
});

beforeEach(() => {
	vi.resetAllMocks();
	forgetAnswers();
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	signInMember();
	findEvent.mockResolvedValue(LEAGUE);
	find.mockResolvedValue(MATCH);
	vi.mocked(services.listEventMatches).mockResolvedValue({ items: [], count: 0 });
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

const slot = (name: RegExp) => page.getByRole('combobox', { name });
const points = (team: 'first' | 'second') =>
	page.getByRole('textbox', { name: `Game 1, ${team} team's points` });
const add = () => page.getByRole('button', { name: 'Add the match' });
const save = () => page.getByRole('button', { name: 'Save the correction' });

async function fillAndAdd() {
	const screen = await render(EventMatchAddPage, { code: LEAGUE.code });
	await slot(/^First team, first player/).fill(tamsin.code!);
	await slot(/^First team, second player/).fill(oren.code!);
	await slot(/^Second team, first player/).fill(bea.code!);
	await slot(/^Second team, second player/).fill(kit.code!);
	await points('first').fill('11');
	await points('second').fill('4');
	await add().click();
	return screen;
}

describe('a remembered refusal', () => {
	const open = () => render(EventMatchCorrectPage, { code: LEAGUE.code, match: CODE });

	it('takes the place of the form on the correction page, as on the match page', async () => {
		keepRefusal(CODE, MATCH_IN_TRIAL);
		await open();
		await expect.element(page.getByText(MATCH_IN_TRIAL)).toBeVisible();
		await expect.element(save()).not.toBeInTheDocument();
	});

	it('gives the form back once the memberships are read again', async () => {
		keepRefusal(CODE, MATCH_IN_TRIAL);
		await open();
		await expect.element(page.getByText(MATCH_IN_TRIAL)).toBeVisible();
		session.organizers = [{ ...MEMBER }];
		await expect.element(save()).toBeVisible();
		await expect.element(page.getByText(MATCH_IN_TRIAL)).not.toBeInTheDocument();
	});
});

it('keeps a refused add on screen, and stops offering one, once the trial is known', async () => {
	// The service reads the memberships again before it throws.
	send.mockImplementation(async () => {
		session.organizers = [IN_TRIAL];
		throw TRIAL;
	});
	const screen = await fillAndAdd();
	await expect.element(page.getByRole('alert').getByText(CHANGES_IN_TRIAL)).toBeVisible();
	await expect.element(page.getByRole('alert')).toHaveFocus();
	await expect.element(points('first')).toHaveValue('11');
	await expect.element(add()).not.toBeInTheDocument();
	expect(send).toHaveBeenCalledOnce();
	await screen.unmount();
	await render(EventMatches, { event: LEAGUE });
	await expect.element(page.getByText(CHANGES_IN_TRIAL)).toBeVisible();
	await expect.element(page.getByRole('link', { name: 'Add a match' })).not.toBeInTheDocument();
});

it('says when the add confirmed a match of another Event, and goes back to this one', async () => {
	const match: Partial<EventMatch> = eventMatch({
		event: { code: 'E-TEST-0002', name: 'Larkspur Summer Ladder', organizer: LEAGUE.organizer }
	});
	delete match.resultsFile;
	send.mockResolvedValue({ match: match as Match, created: false });
	await fillAndAdd();
	await vi.waitFor(() =>
		expect(goto).toHaveBeenCalledExactlyOnceWith(`/organizer/events/${LEAGUE.code}`)
	);
	expect(vi.mocked(toast).mock.calls.map(([text]) => text)).toEqual([
		"This match was already recorded for another event. It is now confirmed. It isn't in this event's list, so you can't correct or void it here."
	]);
});

describe('the answer a change leaves for the next page', () => {
	const openMatch = () => render(EventMatchPage, { code: LEAGUE.code, match: CODE });
	const heading = () => page.getByRole('table', { name: 'Score by game' });

	it('is not used later when the member left that page before it showed', async () => {
		keepMatch(MATCH);
		let answer: (event: OrganizerEvent) => void = () => undefined;
		findEvent.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		const first = await openMatch();
		await first.unmount();
		answer(LEAGUE);
		find.mockResolvedValue(eventMatch({ status: 'voided' }));
		await openMatch();
		await expect.element(page.getByText('Voided', { exact: true })).toBeVisible();
		expect(find).toHaveBeenCalledOnce();
	});

	it('is not kept when the member left the form before it came', async () => {
		let answer: (result: { match: Match; created: boolean }) => void = () => undefined;
		send.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const form = await fillAndAdd();
		await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
		await form.unmount();
		answer({ match: MATCH, created: true });
		await openMatch();
		await expect.element(heading()).toBeVisible();
		expect(find).toHaveBeenCalledOnce();
		expect(goto).not.toHaveBeenCalled();
	});
});
