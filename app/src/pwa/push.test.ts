import { describe, expect, it, vi } from 'vitest';
import {
	FALLBACK_PATH,
	PUSH_ICON,
	openPush,
	pushNotice,
	readPush,
	safePath,
	type ClientsLike,
	type WindowLike
} from './push';

// Made-up OPEN Codes only.
const MATCH = '/matches/M-7QK2-H9WD-3NFA';
const ORIGIN = 'https://app.example.test';

// The in-app list's words (features/notifications/copy.ts), which a push reuses.
const WORDS: Record<string, { title: string; text: string }> = {
	match_confirmation_requested: {
		title: 'A match needs your confirmation',
		text: 'Confirm the score, or dispute it if it is wrong.'
	},
	match_disputed: {
		title: 'A match was disputed',
		text: "It doesn't count while the dispute is open."
	},
	match_held: {
		title: 'A match is on hold',
		text: 'It may repeat another match. Vouch for it if it is right.'
	},
	match_recorded: {
		title: 'A match was recorded',
		text: 'Open it to check the score, and to see if it still needs your confirmation.'
	},
	match_voided: {
		title: 'A match was voided',
		text: 'An organizer removed it or corrected it, so it no longer counts.'
	},
	match_void_disputed: {
		title: 'The void of a match was disputed',
		text: "The match stays voided while the dispute is open. For some event matches, the event's organizer can settle the dispute."
	},
	data_export_ready: {
		title: 'Your data export is ready',
		text: 'Use the link in the email we sent you.'
	}
};

describe('pushNotice', () => {
	it.each(Object.entries(WORDS))('words %s like the in-app list', (kind, copy) => {
		const notice = pushNotice({ kind, url: MATCH });
		expect(notice.title).toBe(copy.title);
		expect(notice.options).toEqual({
			body: copy.text,
			icon: PUSH_ICON,
			tag: MATCH,
			data: { url: MATCH }
		});
	});

	it('words a grouped push and opens Notifications', () => {
		const notice = pushNotice({ kind: 'notifications', url: '/notifications' });
		expect(notice.title).toBe('You have new notifications');
		expect(notice.options.body).toBe('Open the app to see them.');
		expect(notice.options.data.url).toBe('/notifications');
	});

	it.each(['a_kind_from_later', ''])('reads %j as a kind this version does not know', (kind) => {
		const notice = pushNotice({ kind, url: MATCH });
		expect(notice.title).toBe('Something changed');
		expect(notice.options.body).toBe('Open it to see what.');
	});

	it('shows something for a push with no fields or no JSON', () => {
		for (const data of [null, undefined, 'text', 42, {}]) {
			const notice = pushNotice(data);
			expect(notice.title).toBe('Something changed');
			expect(notice.options.data.url).toBe(FALLBACK_PATH);
		}
	});

	it('never shows text the push carries', () => {
		const notice = pushNotice({ kind: 'match_disputed', url: MATCH, title: 'Avery won' });
		expect(JSON.stringify(notice)).not.toContain('Avery');
	});
});

describe('safePath', () => {
	it('keeps a path in the app, with its query', () => {
		expect(safePath(MATCH)).toBe(MATCH);
		expect(safePath('/notifications?x=1')).toBe('/notifications?x=1');
	});

	it.each([
		'https://elsewhere.example/matches',
		'//elsewhere.example/x',
		'/\\elsewhere.example',
		'javascript:alert(1)',
		'matches/M-7QK2-H9WD-3NFA',
		'',
		null,
		7
	])('sends %j to Notifications', (url) => {
		expect(safePath(url)).toBe(FALLBACK_PATH);
	});
});

describe('readPush', () => {
	it('parses the JSON, and gives null for none or a bad one', () => {
		expect(readPush(() => '{"kind":"match_held"}')).toEqual({ kind: 'match_held' });
		expect(readPush(() => 'not json')).toBeNull();
		expect(readPush(null)).toBeNull();
	});
});

function fakeClients(windows: WindowLike[]): ClientsLike {
	return {
		matchAll: vi.fn(async () => windows),
		openWindow: vi.fn(async () => null)
	};
}

const windowAt = (url: string, navigate = vi.fn(async () => null)): WindowLike => ({
	url,
	focus: vi.fn(async () => null),
	navigate
});

describe('openPush', () => {
	it('opens the link in an open window of the app', async () => {
		const open = windowAt(`${ORIGIN}/`);
		const clients = fakeClients([windowAt('https://other.example/'), open]);
		await openPush(clients, ORIGIN, { url: MATCH });
		expect(open.focus).toHaveBeenCalled();
		expect(open.navigate).toHaveBeenCalledWith(`${ORIGIN}${MATCH}`);
		expect(clients.openWindow).not.toHaveBeenCalled();
	});

	it('opens a new window when none is open, or the open one cannot move', async () => {
		const none = fakeClients([]);
		await openPush(none, ORIGIN, { url: MATCH });
		expect(none.openWindow).toHaveBeenCalledWith(`${ORIGIN}${MATCH}`);

		const stuck = windowAt(
			`${ORIGIN}/`,
			vi.fn(async () => {
				throw new TypeError('not controlled');
			})
		);
		const clients = fakeClients([stuck]);
		await openPush(clients, ORIGIN, { url: MATCH });
		expect(clients.openWindow).toHaveBeenCalledWith(`${ORIGIN}${MATCH}`);
	});

	it('opens Notifications for a link off the app', async () => {
		const clients = fakeClients([]);
		await openPush(clients, ORIGIN, { url: 'https://elsewhere.example/' });
		expect(clients.openWindow).toHaveBeenCalledWith(`${ORIGIN}/notifications`);
	});
});
