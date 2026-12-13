/** The Connected apps page (frontend#277) belongs to one account. Made-up players and apps only. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import Page from './connected-apps/+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
const { list } = vi.hoisted(() => ({ list: vi.fn<() => Promise<unknown[]>>() }));
// The call has its own tests against the mock API. Here it is a stand-in.
vi.mock('#lib/features/linking/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listLinkedApps: list
}));

const app = (name: string) => ({
	application: `${name}-id`,
	name,
	owner: { kind: 'platform', organizer: null, name: null },
	scopes: [],
	linked_at: '2026-03-14T18:00:00Z',
	last_used_at: null
});

beforeEach(() => list.mockReset());
afterEach(() => session.reset());

it('reads the list again for another account, and drops the first one', async () => {
	list.mockResolvedValueOnce([app('First Planner')]);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	const screen = await render(Page);
	await expect.element(screen.getByText('First Planner', { exact: true })).toBeVisible();

	list.mockResolvedValueOnce([app('Second Planner')]);
	session.apply({ status: 'signed_in', email: 'other@example.com' });
	await expect.element(screen.getByText('Second Planner', { exact: true })).toBeVisible();
	expect(screen.container.textContent).not.toContain('First Planner');
});

it('asks for nothing and shows no app once the player is signed out', async () => {
	list.mockResolvedValueOnce([app('First Planner')]);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	const screen = await render(Page);
	await expect.element(screen.getByText('First Planner', { exact: true })).toBeVisible();
	session.apply({ status: 'signed_out' });
	await expect.element(screen.getByText('First Planner')).not.toBeInTheDocument();
	await expect
		.element(screen.getByRole('heading', { level: 1, name: 'Connected apps' }))
		.toBeVisible();
	expect(list).toHaveBeenCalledOnce();
});
