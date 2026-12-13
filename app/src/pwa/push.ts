/**
 * What the service worker does with a web push (frontend#340, backend ADR 0075). Pure, so it is
 * tested in node (`push.test.ts`); `src/service-worker/index.ts` wires it to the `push` and
 * `notificationclick` events.
 *
 * A push holds only `kind` and `url`: no names, no scores and no text. The words come from the
 * kind, the same as the in-app list, so a locked screen shows nothing about another player. The
 * backend decides who gets which push (hard rule 6): the worker shows what it is sent.
 */
import { GROUPED_COPY, copyForKind } from '../lib/features/notifications/copy';

/** Where a push with no usable link goes. */
export const FALLBACK_PATH = '/notifications';

/** The app icon, as the manifest has it. */
export const PUSH_ICON = '/icons/icon-192.png';

/** What `showNotification` gets. */
export interface PushNotice {
	title: string;
	options: {
		body: string;
		icon: string;
		/** The link, so a newer push for the same match replaces an older one. */
		tag: string;
		data: { url: string };
	};
}

/**
 * The link as a path in the app, or `FALLBACK_PATH`. Only a path on this origin is kept: one
 * that starts with a single `/` and stays on the origin once resolved, so a push can never open
 * another site.
 */
export function safePath(url: unknown): string {
	if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return FALLBACK_PATH;
	const base = 'https://app.invalid';
	try {
		const resolved = new URL(url, base);
		if (resolved.origin !== base) return FALLBACK_PATH;
		return resolved.pathname + resolved.search + resolved.hash;
	} catch {
		return FALLBACK_PATH;
	}
}

/** The push's JSON, or null when it has none or it does not parse. */
export function readPush(text: (() => string) | null | undefined): unknown {
	if (!text) return null;
	try {
		return JSON.parse(text());
	} catch {
		return null;
	}
}

/** The notification for a push. Anything it does not understand reads as "Something changed". */
export function pushNotice(data: unknown): PushNotice {
	const fields = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
	const kind = typeof fields.kind === 'string' ? fields.kind : '';
	const copy = kind === 'notifications' ? GROUPED_COPY : copyForKind(kind);
	const url = safePath(fields.url);
	return {
		title: copy.title,
		options: { body: copy.text, icon: PUSH_ICON, tag: url, data: { url } }
	};
}

/** The parts of a window client and of `Clients` that opening a link uses. */
export interface WindowLike {
	readonly url: string;
	focus(): Promise<unknown>;
	navigate(url: string): Promise<unknown>;
}
export interface ClientsLike {
	matchAll(options: {
		type: 'window';
		includeUncontrolled: boolean;
	}): Promise<readonly WindowLike[]>;
	openWindow(url: string): Promise<unknown>;
}

/**
 * Open a tapped notification's link: in an open window of the app when there is one, or in a
 * new one. `origin` is the worker's own.
 */
export async function openPush(clients: ClientsLike, origin: string, data: unknown): Promise<void> {
	const path = safePath((data as { url?: unknown } | null)?.url);
	const target = new URL(path, origin).href;
	const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
	const open = windows.find((client) => new URL(client.url).origin === origin);
	if (open) {
		try {
			await open.focus();
			await open.navigate(target);
			return;
		} catch {
			// A window the worker does not control can't be sent elsewhere: open a new one.
		}
	}
	await clients.openWindow(target);
}
