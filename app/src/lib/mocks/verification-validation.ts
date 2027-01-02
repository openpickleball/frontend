/**
 * `OrganizerVerificationRequestIn` the way ninja and pydantic check it, with the backend's field
 * paths (`body.event_links.0`). The messages are the mock's own plain words.
 */
import type { FieldIssue } from './store';

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const missing = (field: string): FieldIssue => ({
	field,
	code: 'missing',
	message: 'Field required'
});

const SUBMISSION_METHODS = ['csv', 'platform', 'own_integration'] as const;
const FIELDS = [
	'website',
	'event_links',
	'events_per_month',
	'matches_per_month',
	'submission_method',
	'platform_name',
	'clubs',
	'note',
	'attests_honest_results',
	// Deprecated: an app released before frontend#1068 still sends it. Any value, never read.
	'attests_no_players_under_13',
	'attests_void_and_unverify'
];
const ATTESTATIONS = ['attests_honest_results', 'attests_void_and_unverify'];
// eslint-disable-next-line no-control-regex
const SPACE_OR_CONTROL = /[\s\u0000-\u001f\u007f-\u009f]/;

/** An `https` link: no user name or password, no spaces or control characters. */
function linkIssue(field: string, value: unknown): FieldIssue | null {
	const bad = (message: string): FieldIssue => ({ field, code: 'invalid_link', message });
	if (typeof value !== 'string') return { field, code: 'string_type', message: 'Enter text.' };
	if (SPACE_OR_CONTROL.test(value)) return bad('A link may not contain spaces.');
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return bad('Enter a link that starts with https://.');
	}
	if (url.protocol !== 'https:') return bad('Enter a link that starts with https://.');
	if (url.username || url.password) return bad('A link may not contain a user name or password.');
	return null;
}

export function verificationRequestIssues(body: unknown): FieldIssue[] {
	if (!isObject(body)) {
		return [
			{
				field: 'body',
				code: 'model_attributes_type',
				message: 'Input should be a valid dictionary or object to extract fields from'
			}
		];
	}
	const issues: FieldIssue[] = [];
	for (const key of Object.keys(body)) {
		if (!FIELDS.includes(key)) {
			issues.push({
				field: `body.${key}`,
				code: 'extra_forbidden',
				message: 'Extra inputs are not permitted'
			});
		}
	}
	const website = body.website;
	if (website !== undefined && website !== null && website !== '') {
		const issue = linkIssue('body.website', website);
		if (issue) issues.push(issue);
	}
	const links = body.event_links;
	if (links === undefined) issues.push(missing('body.event_links'));
	else if (!Array.isArray(links) || links.length < 1 || links.length > 5) {
		issues.push({ field: 'body.event_links', code: 'list_length', message: 'Give 1 to 5 links.' });
	} else {
		links.forEach((link, index) => {
			const issue = linkIssue(`body.event_links.${index}`, link);
			if (issue) issues.push(issue);
		});
	}
	for (const [name, max] of [
		['events_per_month', 1000],
		['matches_per_month', 100000]
	] as const) {
		const value = body[name];
		const field = `body.${name}`;
		if (value === undefined) issues.push(missing(field));
		else if (typeof value !== 'number' || !Number.isInteger(value)) {
			issues.push({ field, code: 'int_type', message: 'Enter a whole number.' });
		} else if (value < 0 || value > max) {
			issues.push({ field, code: 'out_of_range', message: `Enter a number from 0 to ${max}.` });
		}
	}
	const method = body.submission_method;
	if (method === undefined) issues.push(missing('body.submission_method'));
	else if (!(SUBMISSION_METHODS as readonly unknown[]).includes(method)) {
		issues.push({
			field: 'body.submission_method',
			code: 'invalid_choice',
			message: "Input should be 'csv', 'platform' or 'own_integration'"
		});
	}
	const platform = body.platform_name ?? '';
	if (typeof platform !== 'string') {
		issues.push({ field: 'body.platform_name', code: 'string_type', message: 'Enter text.' });
	} else if (method === 'platform') {
		if (!platform.trim() || platform.length > 100) {
			issues.push({
				field: 'body.platform_name',
				code: 'platform_name',
				message: 'Enter the platform name, up to 100 characters.'
			});
		}
	} else if (platform) {
		issues.push({
			field: 'body.platform_name',
			code: 'platform_name',
			message: 'Give a platform name only when you send results through a platform.'
		});
	}
	const clubs = body.clubs ?? [];
	if (!Array.isArray(clubs) || clubs.length > 20 || clubs.some((c) => typeof c !== 'string')) {
		issues.push({ field: 'body.clubs', code: 'clubs', message: 'Name up to 20 clubs, by code.' });
	} else if (new Set(clubs.map((c) => String(c).toUpperCase())).size !== clubs.length) {
		issues.push({ field: 'body.clubs', code: 'clubs', message: 'Name each club once.' });
	}
	const note = body.note ?? '';
	if (typeof note !== 'string') {
		issues.push({ field: 'body.note', code: 'string_type', message: 'Enter text.' });
	} else if (note.length > 1000) {
		issues.push({
			field: 'body.note',
			code: 'string_too_long',
			message: 'Keep the note to 1000 characters or fewer.'
		});
	}
	for (const name of ATTESTATIONS) {
		const value = body[name];
		const field = `body.${name}`;
		if (value === undefined) issues.push(missing(field));
		else if (value !== true) {
			issues.push({ field, code: 'attestation', message: 'Confirm this to send the form.' });
		}
	}
	return issues;
}
