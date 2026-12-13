/**
 * The Platforms route (frontend#519): it belongs to one organizer and one account, and it goes away
 * when this membership does, while others stay. Made-up organizers and platforms only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
/** A row as the backend sends it. */
type Row = {
	application: string;
	name: string;
	relation: 'owner' | 'grant';
	status: 'active';
	granted_at: string | null;
};
const { list } = vi.hoisted(() => ({
	list: vi.fn<(code: string) => Promise<Row[]>>()
}));
// The call has its own tests against the mock API. Here it is a stand-in.
vi.mock('#lib/features/organizer/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listOrganizerPlatforms: list
}));

const member = (organizer: string, name: string): OrganizerMembership => ({
	organizer,
	name,
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
});
const FIRST = member('G-TEST-0001', 'Test Paddle League');
const SECOND = member('G-TEST-0002', 'Saltmarsh Open Play');
const platform = (name: string): Row => ({
	application: `${name}-id`,
	name,
	relation: 'grant',
	status: 'active',
	granted_at: '2026-05-11T12:00:00Z'
});

const open = (code = FIRST.organizer) => render(Page, { params: { code } } as never);
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

beforeEach(() => {
	vi.resetAllMocks();
	list.mockImplementation(async (code) => [platform(`Planner ${code}`)]);
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [FIRST, SECOND];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('the Platforms route', () => {
	it('starts again for another organizer, and drops what the first one left', async () => {
		let answer!: (rows: Row[]) => void;
		list.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		const screen = await open();
		await screen.rerender({ params: { code: SECOND.organizer } } as never);
		await expect.element(screen.getByText('Planner G-TEST-0002', { exact: true })).toBeVisible();
		answer([platform('First Planner')]);
		await pause();
		expect(screen.container.textContent).not.toContain('First Planner');
		await expect.element(screen.getByText(SECOND.name, { exact: true })).toBeVisible();
	});

	it('starts again for another account', async () => {
		const screen = await open();
		await screen.getByRole('textbox', { name: 'Client ID' }).fill('typed-by-the-first');
		list.mockResolvedValue([platform('Second Planner')]);
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		session.organizers = [FIRST];
		session.mfaEnrolled = true;
		await expect.element(screen.getByText('Second Planner', { exact: true })).toBeVisible();
		await expect.element(screen.getByRole('textbox', { name: 'Client ID' })).toHaveValue('');
	});

	it('runs the load again, once, when this membership is lost and another stays', async () => {
		await open();
		session.organizers = [SECOND];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
		session.organizers = [{ ...SECOND }];
		await pause();
		expect(invalidateAll).toHaveBeenCalledOnce();
	});

	it('does not, while the code is only typed another way', async () => {
		const screen = await open('gtest0001');
		await expect.element(screen.getByText(FIRST.name, { exact: true })).toBeVisible();
		session.organizers = [{ ...FIRST }];
		await pause();
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('does not, when a read of the memberships fails', async () => {
		await open();
		session.organizersFailed = true;
		session.organizers = [];
		await pause();
		expect(invalidateAll).not.toHaveBeenCalled();
	});
});
