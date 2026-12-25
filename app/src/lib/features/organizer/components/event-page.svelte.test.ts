import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { OrganizerEvent } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { EVENT_LOAD_ERROR, EVENT_NOT_FOUND } from '../copy.js';
import * as services from '../services.js';
import { EVENT } from '../testing.js';
import EventPage from './event-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	createResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const find = vi.mocked(services.findOrganizerEvent);

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: EVENT.organizer,
			name: 'Larkspur Paddle League',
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

const heading = () => page.getByRole('heading', { level: 1 });
const back = () => page.getByRole('link', { name: 'Organize', exact: true });

describe('EventPage', () => {
	it('shows the Event with its kind and dates, the way back and the form', async () => {
		find.mockResolvedValue(EVENT);
		await render(EventPage, { code: 'e-seed0002' });
		await expect.element(heading()).toHaveTextContent(EVENT.name);
		await expect.element(page.getByText('Tournament · 10 Oct 2026 to 11 Oct 2026')).toBeVisible();
		await expect.element(back()).toHaveAttribute('href', '/organizer');
		await expect.element(page.getByRole('button', { name: 'Check the file' })).toBeVisible();
		expect(find).toHaveBeenCalledWith('e-seed0002');
		expect(document.title).toBe(`${EVENT.name} · OPEN Pickleball`);
	});

	it('shows one date for a one-day Event', async () => {
		const oneDay: OrganizerEvent = { ...EVENT, endDate: EVENT.startDate };
		find.mockResolvedValue(oneDay);
		await render(EventPage, { code: EVENT.code });
		await expect.element(page.getByText('Tournament · 10 Oct 2026', { exact: true })).toBeVisible();
	});

	it('says so when the Event is not found, with the way back', async () => {
		find.mockResolvedValue(null);
		await render(EventPage, { code: 'E-NONE-0000' });
		await expect.element(page.getByText(EVENT_NOT_FOUND)).toBeVisible();
		await expect.element(back()).toBeVisible();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Event', exact: true }))
			.toBeVisible();
		expect(document.title).toBe('Event · OPEN Pickleball');
		await expect
			.element(page.getByRole('button', { name: 'Check the file' }))
			.not.toBeInTheDocument();
	});

	it('shows loading while the Event is read', async () => {
		find.mockImplementation(() => new Promise(() => undefined));
		await render(EventPage, { code: EVENT.code });
		await expect.element(page.getByText('Loading the Event…')).toBeInTheDocument();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Event', exact: true }))
			.toBeVisible();
	});

	it('offers Try again after a failed read', async () => {
		find.mockRejectedValueOnce(
			new AppError({ kind: 'network', status: null, code: 'network', message: 'x', fields: {} })
		);
		find.mockResolvedValueOnce(EVENT);
		await render(EventPage, { code: EVENT.code });
		await expect.element(page.getByText(EVENT_LOAD_ERROR)).toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(heading()).toHaveTextContent(EVENT.name);
		expect(find).toHaveBeenCalledTimes(2);
	});

	it('shows the two-factor prompt in place of the form without two-factor', async () => {
		session.mfaEnrolled = false;
		find.mockResolvedValue(EVENT);
		await render(EventPage, { code: EVENT.code });
		await expect.element(heading()).toHaveTextContent(EVENT.name);
		await expect
			.element(page.getByText('Organizer actions need two-factor authentication.'))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		await expect
			.element(page.getByRole('button', { name: 'Check the file' }))
			.not.toBeInTheDocument();
	});

	it('keeps the way to two-factor when a later read of the memberships fails', async () => {
		session.mfaEnrolled = false;
		find.mockResolvedValue(EVENT);
		await render(EventPage, { code: EVENT.code });
		const link = page.getByRole('link', { name: 'Set up two-factor' });
		await expect.element(link).toBeVisible();
		session.organizers = [];
		session.organizersFailed = true;
		await expect
			.element(page.getByText('Organizer actions need two-factor authentication.'))
			.not.toBeInTheDocument();
		await expect.element(link).toHaveAttribute('href', '/profile/two-factor');
	});

	it('changes nothing when the answer lands for an account that is gone', async () => {
		find.mockRejectedValue(new services.AccountChanged());
		await render(EventPage, { code: EVENT.code });
		await vi.waitFor(() => expect(find).toHaveBeenCalledOnce());
		await expect.element(page.getByText('Loading the Event…')).toBeInTheDocument();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});
});
