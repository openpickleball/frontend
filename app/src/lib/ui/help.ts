/** Where players, organizers and partners write for help. There are no help pages yet. */
export const HELP_EMAIL = 'info@openpb.org';

/**
 * A help link: the row's title, the email's subject and the mailto address. `organizersOnly`
 * rows show only to organizer members, because a non-member sees no organizer wording.
 */
export type HelpLink = { title: string; subject: string; href: string; organizersOnly: boolean };

/** An email to {@link HELP_EMAIL} with the subject filled in, so OPEN can sort the messages. */
export const helpHref = (subject: string) =>
	`mailto:${HELP_EMAIL}?subject=${encodeURIComponent(subject)}`;

const helpLink = (title: string, subject: string, organizersOnly = false): HelpLink => ({
	title,
	subject,
	href: helpHref(subject),
	organizersOnly
});

/** One help email per audience, in the order Settings lists them. */
export const HELP_LINKS: readonly HelpLink[] = [
	helpLink('Help for players', 'Player help'),
	helpLink('Help for organizers', 'Organizer help', true),
	helpLink('Help for partners', 'Partner help')
];
