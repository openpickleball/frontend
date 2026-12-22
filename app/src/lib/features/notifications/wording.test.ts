import { describe, expect, it } from 'vitest';
import type { AppNotification, NotificationKind } from './services.js';
import {
	NOTIFICATION_COPY,
	notificationCopy,
	notificationTarget,
	rowName,
	whenLabel
} from './wording.js';

const notice = (over: Partial<AppNotification> = {}): AppNotification => ({
	handle: 'h1',
	kind: 'match_disputed',
	match: 'M-7QK2-H9WD-3NFA',
	createdAt: '2026-12-04T10:00:00Z',
	readAt: null,
	...over
});

describe('notificationCopy', () => {
	it('words every kind, with no name and no OPEN rating', () => {
		const kinds: NotificationKind[] = [
			'match_confirmation_requested',
			'match_disputed',
			'match_held',
			'match_recorded',
			'match_voided',
			'match_void_disputed',
			'data_export_ready'
		];
		expect(Object.keys(NOTIFICATION_COPY).sort()).toEqual([...kinds].sort());
		for (const kind of kinds) {
			const { title, text } = notificationCopy(kind);
			expect(title.length).toBeGreaterThan(0);
			expect(text.length).toBeGreaterThan(0);
			expect(`${title} ${text}`).not.toMatch(/rating/i);
		}
		expect(notificationCopy('data_export_ready').text).toBe(
			'Use the link in the email we sent you.'
		);
	});

	it('has a plain fallback for a kind the app does not know yet', () => {
		expect(notificationCopy('match_new_kind' as NotificationKind).title).toBe('Something changed');
	});

	it('words a voided match, and opens it (frontend#573)', () => {
		const voided = notice({ kind: 'match_voided' });
		expect(notificationCopy(voided.kind)).toEqual({
			title: 'A match was voided',
			text: 'An organizer removed it or corrected it, so it no longer counts.'
		});
		expect(rowName(voided)).toMatch(
			/^Unread\. A match was voided\. An organizer removed it or corrected it, so it no longer counts\. /
		);
		expect(notificationTarget(voided).route).toBe('/matches/[code]');
	});
});

describe('a disputed void', () => {
	// The same notice goes to the players and to the organizer's members, so it is true for both.
	it('says it was disputed and where it stands, not who did, and opens the match', () => {
		const disputed = notice({ kind: 'match_void_disputed' });
		expect(notificationCopy(disputed.kind)).toEqual({
			title: 'The void of a match was disputed',
			text: "The match stays voided while the dispute is open. For some event matches, the event's organizer can settle the dispute."
		});
		expect(notificationTarget(disputed)).toEqual({
			route: '/matches/[code]',
			code: 'M-7QK2-H9WD-3NFA'
		});
	});
});

describe('notificationTarget', () => {
	it('opens the match by its OPEN Code', () => {
		expect(notificationTarget(notice())).toEqual({
			route: '/matches/[code]',
			code: 'M-7QK2-H9WD-3NFA'
		});
	});

	it('opens Copy of your data for a data export, and Matches for a match kind with no code', () => {
		expect(notificationTarget(notice({ kind: 'data_export_ready', match: null }))).toEqual({
			route: '/profile/data'
		});
		expect(notificationTarget(notice({ match: null }))).toEqual({ route: '/matches' });
	});
});

describe('whenLabel', () => {
	const now = new Date(2026, 11, 4, 15, 0);
	const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

	it('says how long ago, in minutes, then hours today', () => {
		expect(whenLabel(ago(0), now)).toBe('Just now');
		expect(whenLabel(ago(-5), now)).toBe('Just now');
		expect(whenLabel(ago(12), now)).toBe('12 min ago');
		expect(whenLabel(ago(150), now)).toBe('2 h ago');
	});

	it('says Yesterday, then the day', () => {
		expect(whenLabel(new Date(2026, 11, 3, 23, 0).toISOString(), now)).toBe('Yesterday');
		expect(whenLabel(new Date(2026, 11, 2, 9, 0).toISOString(), now)).toBe('2 Dec');
		expect(whenLabel(new Date(2026, 10, 7, 9, 0).toISOString(), now)).toBe('7 Nov');
	});

	it('is empty for a time it cannot read', () => {
		expect(whenLabel('not a time', now)).toBe('');
	});
});

describe('rowName', () => {
	const now = new Date('2026-12-04T10:12:00Z');

	it('starts with "Unread." for an unread one', () => {
		expect(rowName(notice(), now)).toBe(
			"Unread. A match was disputed. It doesn't count while the dispute is open. 12 min ago"
		);
	});

	it('leaves it out once read', () => {
		expect(rowName(notice({ readAt: '2026-12-04T10:05:00Z' }), now)).not.toMatch(/^Unread/);
	});
});
