import { resolve } from '$app/paths';
import { ROUTES } from '#lib/domain/index.js';
import type { TrailItem } from '#lib/ui/breadcrumb/index.js';

/**
 * The breadcrumb trails of the organizer pages (frontend#680). Every organizer page starts at
 * Events, and an Event's pages add the Event, so the steps are written once here, as the player
 * trails are in `features/players/profile-trail.ts`. The last step is the page itself, with no
 * `href`.
 */

/** The first step of every organizer page: Events, the organizer area's home. */
export function eventsStep(): TrailItem {
	return { label: 'Events', href: resolve(ROUTES.organizer) };
}

/** The Event's step, `/organizer/events/{code}`. */
export function eventStep(code: string): TrailItem {
	return { label: 'Event', href: resolve('/organizer/events/[code]', { code }) };
}

/** The step of one match of an Event, `/organizer/events/{code}/matches/{match}`. */
export function eventMatchStep(code: string, match: string): TrailItem {
	return {
		label: 'Match',
		href: resolve('/organizer/events/[code]/matches/[match]', { code, match })
	};
}

/** A trail for an organizer page that is not under an Event: Events › {...steps}. */
export function organizerTrail(...steps: TrailItem[]): TrailItem[] {
	return [eventsStep(), ...steps];
}

/** A trail for a page under one Event: Events › Event › {...steps}. */
export function eventTrail(code: string, ...steps: TrailItem[]): TrailItem[] {
	return organizerTrail(eventStep(code), ...steps);
}
