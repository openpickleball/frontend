import type { EmailKey } from './types.js';

/** The words of the Emails section on Settings. */
export const EMAIL_COPY = {
	section: 'Emails',
	loading: 'Loading your email settings…',
	alwaysSent:
		'Emails that ask you to confirm a match, or tell you that one is disputed, on hold or voided, are always sent.'
} as const;

/** The emails a player can turn off, in the order they show. */
export const EMAIL_ROWS: readonly { key: EmailKey; label: string; description: string }[] = [
	{
		key: 'recorded_match_emails',
		label: 'Email me when a match is recorded for me',
		description:
			'When an organizer or an approved app records a match you played in. This covers the email only. The match still shows in your notifications, and on devices where you allowed them.'
	},
	{
		key: 'rating_change_emails',
		label: 'Email me when my rating changes',
		description:
			'A summary, at most once a day, when matches you played in change your singles or doubles rating.'
	}
];
