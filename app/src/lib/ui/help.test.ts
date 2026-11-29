import { describe, expect, it } from 'vitest';
import { HELP_EMAIL, HELP_LINKS, helpHref } from './help.js';

describe('the help links', () => {
	it('write to info@openpb.org', () => {
		expect(HELP_EMAIL).toBe('info@openpb.org');
	});

	it('build a mailto link with the subject encoded', () => {
		expect(helpHref('Player help')).toBe('mailto:info@openpb.org?subject=Player%20help');
	});

	it('have one email per audience, each with its own subject, organizers for members only', () => {
		expect(HELP_LINKS).toEqual([
			{
				title: 'Help for players',
				subject: 'Player help',
				href: 'mailto:info@openpb.org?subject=Player%20help',
				organizersOnly: false
			},
			{
				title: 'Help for organizers',
				subject: 'Organizer help',
				href: 'mailto:info@openpb.org?subject=Organizer%20help',
				organizersOnly: true
			},
			{
				title: 'Help for partners',
				subject: 'Partner help',
				href: 'mailto:info@openpb.org?subject=Partner%20help',
				organizersOnly: false
			}
		]);
	});
});
