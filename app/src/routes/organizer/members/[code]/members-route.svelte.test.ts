/**
 * The Members route (frontend#517): it belongs to one organizer and one account, and it goes away
 * when this membership does, while others stay. Made-up organizers and players only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
/** A row as the backend sends it. */
type Row = {
	player: string | null;
	display_name: string | null;
	role: 'admin' | 'match_manager';
	you: boolean;
};
const { list, change } = vi.hoisted(() => ({
	list: vi.fn<(code: string) => Promise<Row[]>>(),
	change: vi.fn<() => Promise<Row>>()
}));
// The calls have their own tests against the mock API. Here they are stand-ins.
vi.mock('#lib/features/organizer/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listMembers: list,
	changeMemberRole: change
}));

const membership = (organizer: string, name: string): OrganizerMembership => ({
	organizer,
	name,
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
});
const FIRST = membership('G-TEST-0001', 'Test Paddle League');
const SECOND = membership('G-TEST-0002', 'Saltmarsh Open Play');
const row = (display_name: string): Row => ({
	player: 'P-TEST-0001',
	display_name,
	role: 'match_manager',
	you: false
});

const open = (code = FIRST.organizer) => render(Page, { params: { code } } as never);
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

beforeEach(() => {
	vi.resetAllMocks();
	list.mockImplementation(async (code) => [row(`Corin ${code}`)]);
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [FIRST, SECOND];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('the Members route', () => {
	it('starts again for another organizer, and drops what the first one left', async () => {
		let answer!: (rows: Row[]) => void;
		list.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		const screen = await open();
		await screen.rerender({ params: { code: SECOND.organizer } } as never);
		await expect.element(screen.getByText('Corin G-TEST-0002', { exact: true })).toBeVisible();
		answer([row('First Member')]);
		await pause();
		expect(screen.container.textContent).not.toContain('First Member');
	});

	it('starts again for another account, and drops a change of the first one', async () => {
		let answer!: (row: Row) => void;
		change.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const screen = await open();
		await screen.getByRole('textbox', { name: 'Email' }).fill('typed@example.com');
		await screen.getByRole('button', { name: 'Make admin, Corin G-TEST-0001' }).click();
		await screen.getByRole('alertdialog').getByRole('button', { name: 'Make admin' }).click();
		list.mockResolvedValue([row('Second Member')]);
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		session.organizers = [FIRST];
		session.mfaEnrolled = true;
		await expect.element(screen.getByText('Second Member', { exact: true })).toBeVisible();
		answer({ ...row('Corin'), role: 'admin' });
		await pause();
		await expect.element(screen.getByRole('textbox', { name: 'Email' })).toHaveValue('');
		expect(document.body.textContent).not.toContain('is now an admin');
	});

	it('runs the load again, once, when this membership is lost and another stays', async () => {
		await open();
		session.organizers = [SECOND];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
		session.organizers = [{ ...SECOND }];
		await pause();
		expect(invalidateAll).toHaveBeenCalledOnce();
	});

	it('does not, when a read of the memberships fails', async () => {
		await open();
		session.organizersFailed = true;
		session.organizers = [];
		await pause();
		expect(invalidateAll).not.toHaveBeenCalled();
	});
});
