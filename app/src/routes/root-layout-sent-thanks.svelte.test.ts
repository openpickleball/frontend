/** Once OPEN's pilot is open, a match that waited offline is thanked for when it is sent (frontend#912). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { offlineQueue } from '#lib/features/offline/index.js';
import type { SendOutcome } from '#lib/features/offline/send.js'; // eslint-disable-line boundaries/dependencies -- a type for the stand-in send
import { myCode } from '#lib/features/players/index.js';
import RootLayout from './+layout.svelte';

const queue = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));
vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn(async () => {})
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchSessionExpiry: vi.fn(() => () => {}),
	watchMfaRequired: vi.fn(() => () => {})
}));
// The queue is the real one. Only its send is a stand-in.
vi.mock('#lib/features/offline/send.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	sendQueued: queue.send
}));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const EMAIL = 'quill@example.com';
const RECORDED = buildCode('match', 'REC1111AAAA') as MatchCode;
const sent: SendOutcome = { kind: 'sent', match: { code: RECORDED } as unknown as Match };
const waits: SendOutcome = { kind: 'retry', offline: true };
const refused: SendOutcome = {
	kind: 'refused',
	problem: { kind: 'duplicate', message: 'Made-up refusal.', fields: {} }
};
const made = {
	own: 'P-AAAA-BBBB',
	body: {
		format: 'singles' as const,
		played_on: '2026-11-14',
		team_a: ['P-AAAA-BBBB'],
		team_b: ['P-CCCC-DDDD'],
		games: [{ team_a: 11, team_b: 6 }]
	},
	form: { format: 'singles' }
};

const titles = () =>
	[...document.querySelectorAll('[data-sonner-toast] [data-title]')].map((el) =>
		el.textContent?.trim()
	);
const view = () => document.querySelector<HTMLElement>('[data-sonner-toast] [data-button]');

/** Keep this many matches with no connection, then send them with these answers. */
async function sendKept(...answers: SendOutcome[]) {
	const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
	session.apply({ status: 'signed_in', email: EMAIL });
	render(RootLayout, { children, params: {}, data: {} });
	queue.send.mockResolvedValue(waits);
	for (let kept = 0; kept < answers.length; kept++) await vi.waitFor(() => offlineQueue.add(made));
	await offlineQueue.flush();
	expect(offlineQueue.waiting).toHaveLength(answers.length);
	queue.send.mockReset();
	for (const answer of answers) queue.send.mockResolvedValueOnce(answer);
	await offlineQueue.flush();
}

beforeEach(() => {
	vi.spyOn(myCode, 'peek').mockResolvedValue();
});

afterEach(async () => {
	toast.dismiss();
	await vi.waitFor(() => expect(titles()).toEqual([]));
	await offlineQueue.forget();
	await cleanup();
	vi.restoreAllMocks();
	vi.mocked(goto).mockClear();
	session.reset();
});

describe('a match that waited offline, with the pilot open', () => {
	it('says so for one match, with View to open it', async () => {
		await sendKept(sent);
		await vi.waitFor(() =>
			expect(titles()).toEqual(['Your match was sent. Thanks for helping build OPEN.'])
		);
		view()?.click();
		expect(vi.mocked(goto).mock.calls).toEqual([[`/matches/${RECORDED}`]]);
	});

	it('says so once for two matches, with View to open the list', async () => {
		await sendKept(sent, sent);
		await vi.waitFor(() =>
			expect(titles()).toEqual(['2 matches were sent. Thanks for helping build OPEN.'])
		);
		view()?.click();
		expect(vi.mocked(goto).mock.calls).toEqual([['/matches']]);
	});

	it('says nothing for a match the backend refused', async () => {
		await sendKept(refused);
		expect(offlineQueue.refused).toHaveLength(1);
		toast('Made-up marker');
		await vi.waitFor(() => expect(titles()).toEqual(['Made-up marker']));
	});
});
