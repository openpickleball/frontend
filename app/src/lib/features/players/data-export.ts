/**
 * A copy of the player's data (backend ADR 0051). `requestDataExport` asks the backend to build
 * one: it needs a recent reauthentication, so call it through `withReauth`. The backend then
 * emails the login address a link to `/account/export/{key}`, which works once and lasts
 * 24 hours. That page calls `downloadDataExport` with the key and saves the file with
 * `saveDataExport`.
 */
import { api as appApi, toAppError, unwrap, type ApiOption } from '#lib/api/index.js';

/** The name the backend gives the file. */
export const DATA_EXPORT_FILENAME = 'open-data-export.json';

/**
 * Ask for a copy of the player's data. Resolves with when the request was stored. A 403
 * `reauthentication_required` is the `AppError` that `withReauth` answers with its prompt.
 */
export async function requestDataExport({ api = appApi }: ApiOption = {}): Promise<string> {
	const { requested_at } = await unwrap(api.open.POST('/api/v1/me/export'));
	return requested_at;
}

/**
 * Download the copy with the key from the email. Resolves with the file as the backend sent
 * it, not parsed, so the saved file is the backend's file. The key works once: a used,
 * expired, unknown or other account's key is a 404 `AppError`. An empty 200 is a `server` one.
 */
export async function downloadDataExport(
	key: string,
	{ api = appApi }: ApiOption = {}
): Promise<string> {
	const text: unknown = await unwrap(
		api.open.POST('/api/v1/me/export/download', { body: { key }, parseAs: 'text' })
	);
	// openapi-fetch gives undefined for a 200 with `Content-Length: 0`, and '' for an empty body.
	// Neither is a file, so it is a bad answer from the server, not something to save.
	if (typeof text !== 'string' || text === '') {
		throw toAppError(new SyntaxError('The data export download was empty.'));
	}
	return text;
}

/**
 * How long the object URL stays after the click: 40 seconds, as FileSaver.js keeps it. Some
 * browsers ask the player before saving (a share sheet, an "always ask" setting) and read the URL
 * only once they answer, so an early revoke would drop the download.
 */
export const REVOKE_AFTER_MS = 40_000;

/**
 * Save the file on the device: a temporary object URL, a click on a hidden download link, and
 * the URL revoked `REVOKE_AFTER_MS` after the click.
 */
export function saveDataExport(text: string, doc: Document = document): void {
	const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
	const link = doc.createElement('a');
	link.href = url;
	link.download = DATA_EXPORT_FILENAME;
	link.hidden = true;
	doc.body.append(link);
	try {
		link.click();
	} finally {
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
	}
}
