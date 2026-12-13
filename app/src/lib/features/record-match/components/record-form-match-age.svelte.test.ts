/** The 30-day limit at the date field of the record form (frontend#616). Made-up players. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { parseMatchCode, parsePlayerCode, type Match, type PlayerCode } from '#lib/domain/index.js';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { noDrafts, type Draft, type OrganizerDraft } from '../draft.js';
import type { OrganizerForm } from '../organizer-form.js';
import RecordForm from './record-form.svelte';

function code(key: string): PlayerCode {
	const parsed = parsePlayerCode(PLAYERS.find((p) => p.key === key)!.code);
	if (!parsed.ok) throw new Error('bad fixture code');
	return parsed.value;
}
const matchCode = (() => {
	const parsed = parseMatchCode('M-9QF6-RD2K-X3BP');
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
})();
const recorded = { match: { code: matchCode } as unknown as Match };

const TOO_OLD = 'A match must be recorded within 30 days of the day it was played.';
const BACKEND = 'A match must be sent to OPEN within 30 days of the date it was played.';

beforeEach(() => {
	sessionStorage.clear();
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

const empty = { code: null, name: '' };
/** Tamsin against Kit, singles, 11-6. */
const draftOf = (playedOn: string, score = '11'): Draft => ({
	format: 'singles',
	playedOn,
	gameTarget: 11,
	scoringType: 'side_out',
	winBy: 2,
	scoreCap: '',
	partner: empty,
	opponents: [{ code: code('kit'), name: 'Kit Ashdown' }, empty],
	games: [{ a: score, b: '6' }]
});

async function setup(draft: Draft, props: Record<string, unknown> = {}) {
	const submit = vi.fn().mockResolvedValue(recorded);
	const queue = vi.fn().mockResolvedValue(undefined);
	const write = vi.fn();
	const screen = await render(RecordForm, {
		own: code('tamsin'),
		onrecorded: vi.fn(),
		submit,
		queue,
		drafts: { ...noDrafts, read: () => draft, write },
		...props
	});
	return { screen, submit, queue, write };
}
type Screen = Awaited<ReturnType<typeof setup>>['screen'];

const date = (screen: Screen) => screen.getByLabelText('Date played');
const record = (screen: Screen) => screen.getByRole('button', { name: 'Record and confirm score' });
const inSummary = (screen: Screen, name: string) => screen.getByRole('link', { name });

/** The organizer's form over an Event from `min`, for a new match or a correction. */
function organizerForm(playedOn: string, min: string, asksReason = false) {
	const draft: OrganizerDraft = {
		...draftOf(playedOn),
		first: { code: code('tamsin'), name: 'Tamsin Vale' }
	};
	const organizer: OrganizerForm = {
		asksReason,
		dates: { min, max: '2026-12-14', message: 'Outside the dates.' },
		draft,
		playerNotes: [],
		submitNote: '',
		send: vi.fn().mockResolvedValue(recorded),
		explain: () => null
	};
	return { own: null, organizer };
}

describe('the 30-day limit at the date field', () => {
	it('starts the picker at day 30, and sends a match from that day', async () => {
		const { screen, submit } = await setup(draftOf('2026-11-12'));
		await expect.element(date(screen)).toHaveAttribute('min', '2026-11-12');
		await record(screen).click();
		await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
		expect(submit.mock.calls[0][0]).toMatchObject({ playedOn: '2026-11-12' });
	});

	it('refuses day 31 under the field and in the summary, and keeps what was entered', async () => {
		const { screen, submit, queue, write } = await setup(draftOf('2026-11-11'));
		await record(screen).click();
		await expect.element(inSummary(screen, TOO_OLD)).toBeVisible();
		await expect.element(screen.getByText('Fix 1 thing to record this match')).toBeVisible();
		await expect.element(date(screen)).toHaveAttribute('aria-invalid', 'true');
		await expect.element(date(screen)).toHaveAccessibleDescription(TOO_OLD);
		await expect.element(date(screen)).toHaveValue('2026-11-11');
		expect(submit).not.toHaveBeenCalled();
		expect(queue).not.toHaveBeenCalled();
		expect(write.mock.lastCall?.[1]).toMatchObject({ playedOn: '2026-11-11' });

		await inSummary(screen, TOO_OLD).click();
		await expect.element(date(screen)).toHaveFocus();
	});

	it('shows the error when the field is left', async () => {
		const { screen } = await setup(draftOf('2026-12-12'));
		await date(screen).fill('2026-11-11');
		await date(screen).element().blur();
		await expect.element(date(screen)).toHaveAccessibleDescription(TOO_OLD);
	});

	it('moves the picker to the new day when the field is used after midnight UTC', async () => {
		vi.setSystemTime(new Date('2026-12-12T23:59:00Z'));
		const { screen } = await setup(draftOf('2026-12-01'));
		await expect.element(date(screen)).toHaveAttribute('min', '2026-11-12');
		vi.setSystemTime(new Date('2026-12-13T00:01:00Z'));
		await date(screen).element().focus();
		await expect.element(date(screen)).toHaveAttribute('min', '2026-11-13');
	});

	it('says why when a second try comes after midnight UTC', async () => {
		vi.setSystemTime(new Date('2026-12-12T23:59:00Z'));
		const { screen, submit } = await setup(draftOf('2026-11-12', '7'));
		await record(screen).click();
		await expect.element(screen.getByText('Fix 1 thing to record this match')).toBeVisible();
		await screen.getByLabelText("Game 1, your team's points").fill('11');
		await expect
			.element(screen.getByText('Fix 1 thing to record this match'))
			.not.toBeInTheDocument();
		vi.setSystemTime(new Date('2026-12-13T00:01:00Z'));
		await record(screen).click();
		await expect.element(inSummary(screen, TOO_OLD)).toBeVisible();
		expect(submit).not.toHaveBeenCalled();
	});

	it.each([
		['2026-10-01', '2026-11-12'],
		['2026-12-01', '2026-12-01']
	])('starts the organizer at the later day, for an Event from %s', async (from, min) => {
		const { screen } = await setup(draftOf('2026-12-12'), organizerForm('2026-12-12', from));
		await expect.element(date(screen)).toHaveAttribute('min', min);
	});
});

describe('a correction of an old match', () => {
	it("leaves the player's picker open, and shows the backend's answer at the field", async () => {
		const submit = vi.fn().mockRejectedValue(
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				message: 'The request is not valid.',
				fields: { played_on: [BACKEND] }
			})
		);
		const draft = draftOf('2026-10-02');
		const { screen } = await setup(draft, { submit, correcting: { code: matchCode, draft } });
		await expect.element(date(screen)).not.toHaveAttribute('min');
		await screen.getByRole('button', { name: 'Save the correction' }).click();
		await expect.element(inSummary(screen, BACKEND)).toBeVisible();
		await expect.element(date(screen)).toHaveAccessibleDescription(BACKEND);
		expect(submit).toHaveBeenCalledOnce();
	});

	it("leaves the organizer's picker at the Event's first day", async () => {
		const props = organizerForm('2026-10-02', '2026-10-01', true);
		const { screen } = await setup(draftOf('2026-10-02'), props);
		await expect.element(date(screen)).toHaveAttribute('min', '2026-10-01');
		await screen.getByRole('textbox', { name: 'Reason' }).fill('The score sheet says so.');
		await screen.getByRole('button', { name: 'Save the correction' }).click();
		await vi.waitFor(() => expect(props.organizer.send).toHaveBeenCalledOnce());
	});
});

it('opens a queued match that is too old with one message at its date', async () => {
	const { screen } = await setup(draftOf('2026-12-12'), {
		fixing: { form: draftOf('2026-11-11'), fields: { played_on: [BACKEND] } }
	});
	await expect.element(date(screen)).toHaveValue('2026-11-11');
	await expect.element(date(screen)).toHaveAccessibleDescription(TOO_OLD);
	await expect.element(screen.getByText('Fix 1 thing to record this match')).toBeVisible();
	await expect.element(screen.getByText(BACKEND)).not.toBeInTheDocument();
});
