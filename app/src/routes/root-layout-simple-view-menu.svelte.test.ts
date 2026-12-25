/** The Account menu's "Simple view" item turns Simple view on (frontend#764). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page as screenPage } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: true,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const { default: RootLayout } = await import('./+layout.svelte');

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const props = { children, params: {}, data: {} };

afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

describe('root layout account menu with Simple view offered', () => {
	it('turns Simple view on from the Account sheet', async () => {
		vi.spyOn(myCode, 'peek').mockResolvedValue();
		const turnOn = vi.spyOn(simpleView, 'turnOn').mockResolvedValue();
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await render(RootLayout, props);
		await screenPage.getByRole('button', { name: 'Account', exact: true }).click();
		await screenPage.getByRole('button', { name: 'Simple view' }).click();
		expect(turnOn).toHaveBeenCalledOnce();
	});
});
