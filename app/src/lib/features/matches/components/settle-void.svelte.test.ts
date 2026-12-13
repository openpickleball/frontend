import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { sampleMatch, voidedMatch } from '../testing.js';
import SettleSection from './settle-section.svelte';

// The organizer keeps a disputed void or restores the match (plan `void-disputes`). The services
// are stand-ins; `settle-void-services.test.ts` has the real shape of each refusal.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerVoidDispute: vi.fn(),
	resolveDispute: vi.fn(),
	resolveVoidDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const MATCH = voidedMatch(
	{ open: true, endsOn: '2027-01-11', canDisputeUntil: null },
	{ viewerSide: null }
);
const CODE = MATCH.code;
const NEW = sampleMatch({ code: buildCode('match', 'X4NC2GHJ9VQ') as MatchCode });

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Refused.',
		fields: {},
		...fields
	});
const NOT_FOUND = error({ kind: 'not_found', status: 404 });

const onconflict = vi.fn();
const section = page.getByRole('region', { name: 'Settle this dispute' });
const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
const reason = dialog.getByRole('textbox', { name: 'Reason' });
const alert = dialog.getByRole('alert');

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'a@example.com' });
});
afterEach(() => session.reset());

const open = () => render(SettleSection, { code: CODE, voided: true, onconflict });

async function send(outcome: RegExp, text = 'Checked the score sheet.') {
	await section.getByRole('button', { name: 'Keep or restore' }).click();
	await dialog.getByRole('radio', { name: outcome }).click();
	await reason.fill(text);
	await dialog.getByRole('button', { name: 'Settle the dispute' }).click();
}
const KEEP = /Keep the void/;
const RESTORE = /Restore the match/;

describe('SettleSection for a disputed void', () => {
	it('offers to keep or restore, and to record the right result', async () => {
		await open();
		await expect
			.element(section.getByText(/A player disputed the void of this match\./))
			.toBeVisible();
		await expect
			.element(section.getByRole('link', { name: 'Record the right result' }))
			.toHaveAttribute('href', `/matches/${CODE}/settle`);
		await expect.element(section.getByText('Confirm or void')).not.toBeInTheDocument();
	});

	it('asks for a choice and a reason, and says what each does', async () => {
		await open();
		await section.getByRole('button', { name: 'Keep or restore' }).click();
		const names = dialog
			.getByRole('radio')
			.elements()
			.map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
		expect(names).toEqual([
			"Keep the void The match stays voided and doesn't count.",
			"Restore the match It's recorded again as a new match with a new code."
		]);
		await expect.element(dialog.getByText(/Don't name a player in it/)).toBeVisible();
		await dialog.getByRole('button', { name: 'Settle the dispute' }).click();
		await expect.element(dialog.getByText('Choose how to settle it.')).toBeVisible();
		await expect.element(dialog.getByText('Enter a reason.')).toBeVisible();
		expect(mocked.resolveVoidDispute).not.toHaveBeenCalled();
	});

	it.each([
		['keeps the void', KEEP, 'upheld', MATCH, 'Dispute settled. The match stays voided.'],
		[
			'restores the match',
			RESTORE,
			'restored',
			NEW,
			'Dispute settled. The match was recorded again with a new code.'
		]
	] as const)('%s, says so and goes to the organizer area', async (_, pick, sent, answer, said) => {
		mocked.resolveVoidDispute.mockResolvedValue(answer as Match);
		await open();
		await send(pick);
		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/organizer'));
		expect(mocked.resolveVoidDispute).toHaveBeenCalledExactlyOnceWith(
			CODE,
			sent,
			'Checked the score sheet.'
		);
		expect(mocked.resolveDispute).not.toHaveBeenCalled();
		expect(vi.mocked(toast).mock.calls).toEqual([[said]]);
	});
});

describe('a refused restore keeps the dialog and the reason', () => {
	const kept = async () => {
		await expect.element(alert).toHaveFocus();
		await expect.element(reason).toHaveValue('Checked the score sheet.');
		await expect.element(dialog.getByRole('radio', { name: RESTORE })).toBeChecked();
		expect(goto).not.toHaveBeenCalled();
		expect(onconflict).not.toHaveBeenCalled();
	};

	it("shows the API's reasons, and offers the right result", async () => {
		mocked.resolveVoidDispute.mockRejectedValue(
			error({
				kind: 'validation',
				status: 422,
				fields: { 'match.played_on': ["The date played must fall within the event's dates."] }
			})
		);
		await open();
		await send(RESTORE);
		await kept();
		await expect
			.element(alert.getByText("The match can't be restored as it was recorded."))
			.toBeVisible();
		await expect.element(alert.getByText(/must fall within the event's dates/)).toBeVisible();
		await expect
			.element(alert.getByRole('link', { name: 'Record the right result' }))
			.toHaveAttribute('href', `/matches/${CODE}/settle`);
	});

	it('says the result was already recorded again', async () => {
		mocked.resolveVoidDispute.mockRejectedValue(
			error({ kind: 'duplicate', status: 409, code: 'duplicate_match' })
		);
		await open();
		await send(RESTORE);
		await kept();
		await expect.element(alert.getByText(/already recorded again/)).toBeVisible();
		await expect.element(alert.getByRole('link')).not.toBeInTheDocument();
	});

	it("says a club's consent is missing while the dispute is still listed", async () => {
		mocked.resolveVoidDispute.mockRejectedValue(NOT_FOUND);
		mocked.findOrganizerVoidDispute.mockResolvedValue(MATCH);
		await open();
		await send(RESTORE);
		await kept();
		await expect.element(alert.getByText(/needs the club's consent/)).toBeVisible();
	});

	it('says both reasons when that read fails', async () => {
		mocked.resolveVoidDispute.mockRejectedValue(NOT_FOUND);
		mocked.findOrganizerVoidDispute.mockRejectedValue(error({}));
		await open();
		await send(RESTORE);
		await kept();
		await expect
			.element(
				alert.getByText(
					/may no longer be a member of its organizer, or it may need a club's consent/
				)
			)
			.toBeVisible();
	});
});

describe('a refusal that ends the settling', () => {
	it.each([
		['a restore no longer listed', RESTORE],
		['keeping the void', KEEP]
	])('closes the dialog and says why, on a 404 of %s', async (_, pick) => {
		mocked.resolveVoidDispute.mockRejectedValue(NOT_FOUND);
		mocked.findOrganizerVoidDispute.mockResolvedValue(null);
		await open();
		await send(pick);
		await expect.element(dialog).not.toBeInTheDocument();
		const state = section.getByText(/^You can't settle this dispute\./);
		await expect.element(state).toHaveFocus();
		await expect.element(section.getByRole('button')).not.toBeInTheDocument();
		if (pick === KEEP) expect(mocked.findOrganizerVoidDispute).not.toHaveBeenCalled();
	});

	it('closes the dialog and has the page read the match again on a conflict', async () => {
		mocked.resolveVoidDispute.mockRejectedValue(error({ kind: 'conflict', status: 409 }));
		await open();
		await send(RESTORE);
		await expect.element(dialog).not.toBeInTheDocument();
		expect(onconflict).toHaveBeenCalledOnce();
	});
});

describe('a late answer, after the account changed', () => {
	it.each([
		['an answer', (done: PromiseWithResolvers<Match>) => done.resolve(NEW)],
		['a refusal', (done: PromiseWithResolvers<Match>) => done.reject(NOT_FOUND)]
	])('shows B no toast, goes nowhere and reads nothing for %s', async (_, settle) => {
		const done = Promise.withResolvers<Match>();
		mocked.resolveVoidDispute.mockReturnValue(done.promise);
		await open();
		await send(RESTORE);
		await expect.element(dialog.getByRole('button', { name: 'Sending…' })).toBeVisible();
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		settle(done);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(toast).not.toHaveBeenCalled();
		expect(goto).not.toHaveBeenCalled();
		expect(mocked.findOrganizerVoidDispute).not.toHaveBeenCalled();
	});

	it("says nothing to B when only the consent's read comes late", async () => {
		const read = Promise.withResolvers<Match | null>();
		mocked.resolveVoidDispute.mockRejectedValue(NOT_FOUND);
		mocked.findOrganizerVoidDispute.mockReturnValue(read.promise);
		await open();
		await send(RESTORE);
		await expect.poll(() => mocked.findOrganizerVoidDispute.mock.calls.length).toBe(1);
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		read.resolve(MATCH);
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(alert).not.toBeInTheDocument();
	});
});
