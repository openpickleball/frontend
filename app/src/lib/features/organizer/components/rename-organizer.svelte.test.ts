/** Rename, on "Your organizers" (frontend#517). Made-up organizers only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import YourOrganizers from './your-organizers.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	renameOrganizer: vi.fn()
}));
const rename = vi.mocked(services.renameOrganizer);

const ORG = 'Saltmarsh Open Play';
const UNVERIFIED: OrganizerMembership = {
	organizer: 'G-TEST-0001',
	name: ORG,
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const VERIFIED = {
	...UNVERIFIED,
	organizer: 'G-TEST-0002',
	name: 'Fenwick Ladder',
	verified: true
};
const LOCKED = (name: string) =>
	`OPEN verified ${name} under this name, so it can't be changed here. Only OPEN can change it.`;

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'It failed.',
		fields: {},
		...fields
	});

type Screen = Awaited<ReturnType<typeof render>>;
const dialog = (screen: Screen) => screen.getByRole('dialog');
const opener = (screen: Screen, name = ORG) =>
	screen.getByRole('button', { name: `Rename ${name}`, exact: true });
const field = (screen: Screen) => dialog(screen).getByRole('textbox', { name: 'Organizer name' });
const save = (screen: Screen) => dialog(screen).getByRole('button', { name: 'Save' });
const focused = () => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

async function opened(name = ORG) {
	const screen = await render(YourOrganizers);
	await opener(screen, name).click();
	await expect.element(dialog(screen)).toBeVisible();
	return screen;
}
async function saved(name: string) {
	const screen = await opened();
	await field(screen).fill(name);
	await save(screen).click();
	return screen;
}

beforeEach(() => {
	vi.resetAllMocks();
	rename.mockImplementation(async (code, name) => {
		session.organizers = session.organizers!.map((m) =>
			m.organizer === code ? { ...m, name } : m
		);
	});
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [UNVERIFIED, VERIFIED];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('the row', () => {
	it('has Rename and Members for an admin, and only Platforms for a match manager', async () => {
		session.organizers = [UNVERIFIED, { ...VERIFIED, role: 'match_manager' }];
		const screen = await render(YourOrganizers);
		await expect
			.element(screen.getByRole('link', { name: `Members for ${ORG}`, exact: true }))
			.toHaveAttribute('href', '/organizer/members/G-TEST-0001');
		await expect.element(opener(screen)).toBeVisible();
		const manager = screen.getByRole('listitem').nth(1);
		expect(manager.getByRole('button').elements()).toHaveLength(0);
		expect(manager.getByRole('link').elements()).toHaveLength(1);
	});
});

describe('the dialog', () => {
	it('has the name filled in, sends it trimmed, closes, says so and gives focus back', async () => {
		const screen = await opened();
		await expect.element(field(screen)).toHaveValue(ORG);
		await expect.element(field(screen)).toHaveFocus();
		await field(screen).fill('  Saltmarsh Paddle Crew ');
		await save(screen).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(rename.mock.calls).toEqual([['G-TEST-0001', 'Saltmarsh Paddle Crew']]);
		expect(toast).toHaveBeenCalledExactlyOnceWith('Name changed', {
			description: 'Saltmarsh Paddle Crew'
		});
		await expect.element(opener(screen, 'Saltmarsh Paddle Crew')).toHaveFocus();
	});

	it.each([
		['an empty name', '   ', 'Enter a name for the organizer.'],
		['a long one', 'x'.repeat(201), 'Keep the name to 200 characters or fewer.']
	])('refuses %s without a call', async (_, name, text) => {
		const screen = await saved(name);
		await expect.element(field(screen)).toHaveAccessibleDescription(text);
		await expect.element(field(screen)).toHaveFocus();
		expect(rename).not.toHaveBeenCalled();
	});

	it('cannot close or be sent again while it is out', async () => {
		let answer!: () => void;
		rename.mockReturnValue(new Promise<void>((resolve) => (answer = resolve)));
		const screen = await saved('Other');
		await expect.element(save(screen)).toHaveAttribute('aria-busy', 'true');
		(save(screen).element() as HTMLElement).click();
		(dialog(screen).getByRole('button', { name: 'Cancel' }).element() as HTMLElement).click();
		await userEvent.keyboard('{Escape}');
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(dialog(screen)).toBeVisible();
		expect(rename).toHaveBeenCalledOnce();
		answer();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
	});

	it('changes nothing on Cancel, and starts from the name again', async () => {
		const screen = await opened();
		await field(screen).fill('Other');
		await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
		await expect.element(opener(screen)).toHaveFocus();
		await opener(screen).click();
		await expect.element(field(screen)).toHaveValue(ORG);
		expect(rename).not.toHaveBeenCalled();
	});

	it('has no form for a verified organizer, and says why', async () => {
		const screen = await opened('Fenwick Ladder');
		await expect.element(dialog(screen)).toMatchTextContent(LOCKED('Fenwick Ladder'));
		expect(dialog(screen).getByRole('textbox').elements()).toHaveLength(0);
		await dialog(screen).getByRole('button', { name: 'Close' }).click();
		await expect.element(opener(screen, 'Fenwick Ladder')).toHaveFocus();
	});

	it('says the same after a 409 name_locked, with focus on it', async () => {
		rename.mockRejectedValue(error({ kind: 'conflict', status: 409, code: 'name_locked' }));
		const screen = await saved('Other');
		await vi.waitFor(() => expect(focused()).toBe(LOCKED(ORG)));
		await expect.element(field(screen)).not.toBeInTheDocument();
	});

	it('points to two-factor when there is none, and sends nothing', async () => {
		session.mfaEnrolled = false;
		const screen = await opened();
		await expect
			.element(dialog(screen).getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		await expect.element(field(screen)).not.toBeInTheDocument();
	});

	it('points to two-factor after a 403 mfa_required, with focus on it', async () => {
		rename.mockRejectedValue(error({ kind: 'forbidden', status: 403, code: 'mfa_required' }));
		await saved('Other');
		await vi.waitFor(() => expect(focused()).toContain('Set up two-factor'));
	});

	it('shows a 422 on the field', async () => {
		rename.mockRejectedValue(
			error({
				kind: 'validation',
				status: 422,
				fields: { name: ['The name has a bad character.'] }
			})
		);
		const screen = await saved('Other');
		await expect
			.element(field(screen))
			.toHaveAccessibleDescription('The name has a bad character.');
		await expect.element(field(screen)).toHaveFocus();
	});

	it.each([
		[
			'a 404',
			{ kind: 'not_found', status: 404 } as const,
			`You can't rename ${ORG} right now. You may not be an admin any more. If you became one lately, you may have to wait.`
		],
		[
			'a limit',
			{ kind: 'throttled', status: 429, retryAfter: 60 } as const,
			'Too many requests. Try again in a minute.'
		],
		['a lost connection', { kind: 'network', status: null } as const, 'It failed.'],
		['another failure', {}, 'It failed.']
	])('says why after %s, and keeps what was typed', async (_, fields, text) => {
		rename.mockRejectedValue(error(fields));
		const screen = await saved('Other');
		await vi.waitFor(() => expect(focused()).toBe(text));
		await expect.element(field(screen)).toHaveValue('Other');
	});

	it('stays, with its reason, when the refusal took the membership away', async () => {
		rename.mockImplementation(async () => {
			session.organizers = [VERIFIED];
			throw error({ kind: 'not_found', status: 404 });
		});
		const screen = await saved('Other');
		await vi.waitFor(() => expect(focused()).toContain(`You can't rename ${ORG} right now.`));
		await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(document.activeElement).not.toBe(document.body);
	});
});
