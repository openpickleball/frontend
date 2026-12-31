/** Singles or Doubles in the address of `/clubs/{code}` (frontend#993), for a signed-in player only. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import type { FormatPick } from '#lib/features/players/index.js';

const at = vi.hoisted(() => ({ url: new URL('http://localhost/clubs/C-JNPR-4CRG') }));
const goto = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('$app/state', () => ({ page: at, navigating: { to: null, type: null } }));
vi.mock('$app/navigation', () => ({ goto, afterNavigate: vi.fn() }));

let pick: FormatPick;
vi.mock('#lib/features/clubs/index.js', async (actual) => {
	const Stub = (await import('../players/[code]/page-stub.test.svelte')).default;
	return {
		...(await actual<object>()),
		ClubPage: (anchor: unknown, props: { code: string; pick: FormatPick }) => {
			pick = props.pick;
			return Stub(anchor as never, { kind: 'Club', code: props.code });
		}
	};
});
const { default: Page } = await import('./[code]/+page.svelte');

const CODE = 'C-JNPR-4CRG';
const open = (search: string, format: string | null, welcome = false) => {
	at.url = new URL(`http://localhost/clubs/${CODE}${search}`);
	return render(Page, { params: { code: CODE }, data: { welcome, format } } as never);
};
beforeEach(() => {
	goto.mockClear();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

it('opens on the format in the address, and on Doubles without one', async () => {
	await open('?format=singles', 'singles');
	await expect.element(page.getByText(`Club page for ${CODE}`)).toBeVisible();
	expect(pick.group).toBe('singles');
	await cleanup();
	await open('', null);
	expect(pick.group).toBe('doubles');
	expect(goto).not.toHaveBeenCalled();
});

it('puts a pick in the address with no new history entry, and leaves Doubles out', async () => {
	await open('', null);
	pick.pick('singles');
	const options = { replace: true, reset: false };
	await vi.waitFor(() =>
		expect(goto.mock.calls).toEqual([[`/clubs/${CODE}?format=singles`, options]])
	);
	at.url = new URL(`http://localhost/clubs/${CODE}?format=singles`);
	pick.pick('doubles');
	await vi.waitFor(() => expect(goto).toHaveBeenLastCalledWith(`/clubs/${CODE}`, options));
});

it("leaves a visitor's address as it is", async () => {
	session.reset();
	await open('?ref=poster', null, true);
	await expect
		.element(page.getByRole('link', { name: 'Sign in' }))
		.toHaveAttribute(
			'href',
			`/account/login?next=${encodeURIComponent(`/clubs/${CODE}?ref=poster`)}`
		);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(goto).not.toHaveBeenCalled();
});
