import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/paths', () => ({
	resolve: (path: string, params: Record<string, string> = {}) =>
		path.replace(/\[(\w+)\]/g, (_, key: string) => params[key] ?? '')
}));

const { eventMatchStep, eventStep, eventTrail, organizeStep, organizerTrail } =
	await import('./trail.js');

describe('organizer trail steps', () => {
	it('starts every organizer page at Organize', () => {
		expect(organizeStep()).toEqual({ label: 'Organize', href: '/organizer' });
	});

	it('links the Event step to its page', () => {
		expect(eventStep('E-ABCD')).toEqual({ label: 'Event', href: '/organizer/events/E-ABCD' });
	});

	it('links a match step to the match page under its Event', () => {
		expect(eventMatchStep('E-ABCD', 'M-WXYZ')).toEqual({
			label: 'Match',
			href: '/organizer/events/E-ABCD/matches/M-WXYZ'
		});
	});
});

describe('organizer trails', () => {
	it('puts the page after Organize', () => {
		expect(organizerTrail({ label: 'Members' })).toEqual([
			{ label: 'Organize', href: '/organizer' },
			{ label: 'Members' }
		]);
	});

	it('is just Organize with no steps', () => {
		expect(organizerTrail()).toEqual([{ label: 'Organize', href: '/organizer' }]);
	});

	it('puts an Event page under Organize and the Event', () => {
		expect(eventTrail('E-ABCD', { label: 'Add a match' })).toEqual([
			{ label: 'Organize', href: '/organizer' },
			{ label: 'Event', href: '/organizer/events/E-ABCD' },
			{ label: 'Add a match' }
		]);
	});

	it('keeps the match step in the correct page trail', () => {
		expect(
			eventTrail('E-ABCD', eventMatchStep('E-ABCD', 'M-WXYZ'), { label: 'Correct this match' })
		).toEqual([
			{ label: 'Organize', href: '/organizer' },
			{ label: 'Event', href: '/organizer/events/E-ABCD' },
			{ label: 'Match', href: '/organizer/events/E-ABCD/matches/M-WXYZ' },
			{ label: 'Correct this match' }
		]);
	});
});
