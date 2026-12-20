import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { kit, oren, deletedPlayer, sampleMatch, tamsin, team } from '../testing.js';
import SettleView from './settle-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	standingAfterSettle: vi.fn()
}));
const find = vi.mocked(services.findOrganizerDispute);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });
const CODE = MATCH.code;

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Refused.',
		fields: {},
		...fields
	});

const settle = vi.fn();
const reason = () => page.getByRole('textbox', { name: 'Reason' });
const save = () => page.getByRole('button', { name: 'Save the correction' });

beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(services.standingAfterSettle).mockResolvedValue('counts');
	// The route's load waits for the memberships, so they are known when the page opens.
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: EVENT.organizer,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('SettleView', () => {
	it('opens the form from the disputes list, filled from the match, with no "you"', async () => {
		find.mockResolvedValue(MATCH);
		const screen = await render(SettleView, { code: CODE, settle });
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Correct the score');
		await expect.element(page.getByRole('heading', { name: 'First team' })).toBeVisible();
		await expect.element(page.getByRole('heading', { name: 'Second team' })).toBeVisible();
		await expect.element(page.getByText('Tamsin Vale')).toBeVisible();
		await expect.element(page.getByText('Kit Ashdown')).toBeVisible();
		await expect.element(reason()).toBeVisible();
		await expect
			.element(save())
			.toHaveAccessibleDescription(
				"This voids the disputed match and records the corrected one with a new match code. The corrected match is confirmed, and counts unless it's on hold."
			);
		expect(find).toHaveBeenCalledWith(CODE);
		expect(screen.container.textContent).not.toMatch(/Your team|Opponents|Your OPEN code/);
		expect(screen.container.textContent).not.toContain('O-TEST-0001');
	});

	it('sends nothing without a reason', async () => {
		find.mockResolvedValue(MATCH);
		await render(SettleView, { code: CODE, settle });
		await save().click();
		await expect.element(page.getByRole('link', { name: 'Enter a reason.' })).toBeVisible();
		expect(settle).not.toHaveBeenCalled();
	});

	it('saves the correction, says so and goes to the organizer area', async () => {
		find.mockResolvedValue(MATCH);
		settle.mockResolvedValue({ match: sampleMatch({ status: 'confirmed', event: EVENT }) });
		await render(SettleView, { code: CODE, settle });
		await reason().fill('The score sheet says 11 to 4.');
		await save().click();
		await vi.waitFor(() =>
			expect(toast).toHaveBeenCalledWith('Correction saved. The corrected match counts.')
		);
		expect(goto).toHaveBeenCalledWith('/organizer');
		expect(settle.mock.calls[0][0]).toBe(CODE);
		expect(settle.mock.calls[0][2]).toBe('The score sheet says 11 to 4.');
	});

	it("says the dispute isn't open to settle when the list hasn't got it", async () => {
		find.mockResolvedValue(null);
		await render(SettleView, { code: CODE, settle });
		await expect
			.element(
				page.getByText(
					"This dispute isn't open for you to settle. It may have been settled already."
				)
			)
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Back to disputes' }))
			.toHaveAttribute('href', '/organizer');
		await expect.element(reason()).not.toBeInTheDocument();
	});

	it('offers no form for a match with a hidden player, and links back to the match', async () => {
		find.mockResolvedValue(
			sampleMatch({
				status: 'disputed',
				event: EVENT,
				teamA: team('a', tamsin, oren),
				teamB: team('b', deletedPlayer, kit)
			})
		);
		await render(SettleView, { code: CODE, settle });
		await expect
			.element(
				page.getByText(
					/has a deleted or inactive account, so the app can't name them in a correction/
				)
			)
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See the match' }))
			.toHaveAttribute('href', `/matches/${CODE}`);
		await expect.element(reason()).not.toBeInTheDocument();
	});

	it('on a 409 reads the list again and says there is nothing to settle', async () => {
		find.mockResolvedValueOnce(MATCH).mockResolvedValue(null);
		settle.mockRejectedValue(error({ kind: 'conflict', status: 409, code: 'conflict' }));
		await render(SettleView, { code: CODE, settle });
		await reason().fill('Checked.');
		await save().click();
		const gone = page.getByText('This match is no longer disputed, so there is nothing to settle.');
		await expect.element(gone).toBeVisible();
		await expect.element(gone).toHaveFocus();
		await expect
			.element(page.getByRole('link', { name: 'Back to disputes' }))
			.toHaveAttribute('href', '/organizer');
		expect(find).toHaveBeenCalledTimes(2);
	});

	it("on a 404 says the member can't settle it, with the club part, and keeps the form", async () => {
		find.mockResolvedValue(MATCH);
		settle.mockRejectedValue(error({ kind: 'not_found', status: 404, code: 'not_found' }));
		await render(SettleView, { code: CODE, settle });
		await reason().fill('Checked.');
		await save().click();
		await expect
			.element(
				page.getByText(
					"You can't settle this dispute. You may no longer be a member of its organizer, or it may need a club's consent."
				)
			)
			.toBeVisible();
		await expect.element(reason()).toHaveValue('Checked.');
	});

	it('says the match did not load, with Try again, when the list fails', async () => {
		find.mockRejectedValueOnce(error({ kind: 'network', status: null })).mockResolvedValue(MATCH);
		await render(SettleView, { code: CODE, settle });
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(reason()).toBeVisible();
	});
});
