import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AGREEMENTS_REQUIRED_MESSAGE, AppError } from '#lib/api/index.js';
import { agreements, session } from '#lib/features/auth/index.js';
import EmailSettings from './email-settings.svelte';
import type { EmailChoices, EmailKey } from './types.js';

const ON: EmailChoices = { recorded_match_emails: true, rating_change_emails: true };
const RECORDED = 'Email me when a match is recorded for me';
const RATING = 'Email me when my rating changes';

const failure = (code = 'server_error') =>
	new AppError({ kind: 'server', status: 500, code, message: 'Something went wrong.', fields: {} });

/** A fake backend for `me/player`'s two choices. */
function backend(start: EmailChoices | null = ON) {
	let held = start;
	return {
		fetchMyEmails: vi.fn(async (): Promise<EmailChoices | null> => held),
		updateMyEmail: vi.fn(async (key: EmailKey, on: boolean): Promise<EmailChoices> => {
			held = { ...(held ?? ON), [key]: on };
			return held;
		})
	};
}

beforeEach(() => {
	session.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
	agreements.status = 'clear';
});

describe('EmailSettings', () => {
	it('shows both switches as the backend has them, each with what it covers', async () => {
		const deps = backend({ ...ON, rating_change_emails: false });
		const screen = await render(EmailSettings, { deps });
		await expect.element(screen.getByRole('region', { name: 'Emails' })).toBeVisible();
		const recorded = screen.getByRole('switch', { name: RECORDED });
		const rating = screen.getByRole('switch', { name: RATING });
		await expect.element(recorded).toBeChecked();
		await expect.element(rating).not.toBeChecked();
		await expect
			.element(recorded)
			.toHaveAccessibleDescription(
				'When an organizer or an approved app records a match you played in. This covers the email only. The match still shows in your notifications, and on devices where you allowed them.'
			);
		await expect
			.element(rating)
			.toHaveAccessibleDescription(
				'A summary, at most once a day, when matches you played in change your singles or doubles rating.'
			);
		await expect
			.element(
				screen.getByText(
					'Emails that ask you to confirm a match, or tell you that one is disputed, on hold or voided, are always sent.'
				)
			)
			.toBeVisible();
		expect(deps.fetchMyEmails).toHaveBeenCalledTimes(1);
	});

	it('locks neither switch, and says nothing about an age or an OPEN rating', async () => {
		const screen = await render(EmailSettings, { deps: backend() });
		const switches = screen.getByRole('switch');
		await expect.element(switches.first()).toBeEnabled();
		await expect.element(switches.last()).toBeEnabled();
		expect(switches.elements()).toHaveLength(2);
		expect(screen.container.textContent).not.toMatch(/\b(age|aged|18|adult|OPEN)\b/);
	});

	it('saves only the switch the player moved', async () => {
		const deps = backend();
		const screen = await render(EmailSettings, { deps });
		const rating = screen.getByRole('switch', { name: RATING });
		await rating.click();
		await expect.element(rating).not.toBeChecked();
		await expect.element(screen.getByRole('switch', { name: RECORDED })).toBeChecked();
		expect(deps.updateMyEmail.mock.calls).toEqual([['rating_change_emails', false]]);
		await rating.click();
		await expect.element(rating).toBeChecked();
		expect(deps.updateMyEmail).toHaveBeenLastCalledWith('rating_change_emails', true);
	});

	it('puts the switch back and says why when the save fails', async () => {
		let fail!: (error: unknown) => void;
		const updateMyEmail = vi.fn(() => new Promise<EmailChoices>((_, reject) => (fail = reject)));
		const screen = await render(EmailSettings, { deps: { ...backend(), updateMyEmail } });
		const recorded = screen.getByRole('switch', { name: RECORDED });
		await recorded.click();
		await expect.element(recorded).not.toBeChecked();
		fail(failure());
		await expect.element(recorded).toBeChecked();
		await expect.element(screen.getByRole('alert')).toHaveTextContent('Something went wrong.');
	});

	it('puts the switch back when the save fails at once', async () => {
		const updateMyEmail = vi.fn(() => Promise.reject(failure()));
		const screen = await render(EmailSettings, { deps: { ...backend(), updateMyEmail } });
		const recorded = screen.getByRole('switch', { name: RECORDED });
		await recorded.click();
		await expect.element(screen.getByRole('alert')).toBeVisible();
		await expect.element(recorded).toBeChecked();
	});

	it('says that the settings are loading', async () => {
		const fetchMyEmails = () => new Promise<EmailChoices | null>(() => {});
		const screen = await render(EmailSettings, { deps: { fetchMyEmails } });
		await expect.element(screen.getByRole('heading', { name: 'Emails' })).toBeVisible();
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Loading your email settings…');
		await expect.element(screen.getByRole('switch')).not.toBeInTheDocument();
	});

	it('says that the read failed, and Try again reads again', async () => {
		const deps = backend();
		deps.fetchMyEmails.mockRejectedValueOnce(failure());
		const screen = await render(EmailSettings, { deps });
		await expect
			.element(
				screen.getByText(
					"We can't load your settings right now. Something went wrong on our side. Wait a moment, then try again."
				)
			)
			.toBeVisible();
		await expect.element(screen.getByRole('heading', { name: 'Emails' })).toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(screen.getByRole('switch', { name: RECORDED })).toBeChecked();
	});

	it('points to the updated terms when they hold the read', async () => {
		agreements.status = 'held';
		const deps = backend();
		deps.fetchMyEmails.mockRejectedValueOnce(failure('agreements_required'));
		const screen = await render(EmailSettings, { deps });
		await expect.element(screen.getByText(AGREEMENTS_REQUIRED_MESSAGE)).toBeVisible();
	});

	it('shows nothing for an account with no player', async () => {
		const deps = backend(null);
		const screen = await render(EmailSettings, { deps });
		await expect.element(screen.getByRole('region')).not.toBeInTheDocument();
		expect(deps.fetchMyEmails).toHaveBeenCalledTimes(1);
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('reads nothing while a sign out is under way or not confirmed', async () => {
		session.signOutUnconfirmed = true;
		const deps = backend();
		const screen = await render(EmailSettings, { deps });
		expect(deps.fetchMyEmails).not.toHaveBeenCalled();
		session.signOutUnconfirmed = false;
		await expect.element(screen.getByRole('switch', { name: RECORDED })).toBeVisible();
		expect(deps.fetchMyEmails).toHaveBeenCalledTimes(1);
	});
});
