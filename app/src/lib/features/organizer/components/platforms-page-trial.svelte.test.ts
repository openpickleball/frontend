/**
 * The Platforms page while the organizer is in its trial (frontend#519): nobody confirms a match for
 * it then, a platform included. Made-up organizers and platforms only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import PlatformsPage from './platforms-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerPlatforms: vi.fn()
}));

const ORG = 'Saltmarsh Open Play';
const MEANS = `With access, a platform can act for ${ORG}. If OPEN approved it to send matches, it can add and confirm matches in the Events of ${ORG}, and correct or void the ones it sent.`;
const TRIAL = `${ORG} is in its trial, so a platform can't confirm a match for it yet. A match counts once a player on each team confirms it, or an OPEN moderator releases it.`;
const AT_ONCE =
	'Access starts at once. Only enter a client ID that you got from the platform itself.';

const member = (in_trial: boolean) => ({
	organizer: 'G-QH5D-9VLM',
	name: ORG,
	role: 'admin' as const,
	verified: true,
	verification_requested: false,
	in_trial,
	trial: null
});

beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(services.listOrganizerPlatforms).mockResolvedValue([]);
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

/** The paragraphs of the Grant access section before its form, in order. */
async function grantText(in_trial: boolean) {
	session.organizers = [member(in_trial)];
	const screen = await render(PlatformsPage, { code: 'G-QH5D-9VLM' });
	const section = screen.getByRole('region', { name: 'Grant access' });
	await expect.element(section.getByRole('textbox', { name: 'Client ID' })).toBeVisible();
	return Array.from(section.element().querySelectorAll('p'))
		.filter((paragraph) => !paragraph.closest('form'))
		.map((paragraph) => paragraph.textContent?.trim());
}

it('says, in the trial, that a platform cannot confirm a match yet, and what makes one count', async () => {
	expect(await grantText(true)).toEqual([MEANS, TRIAL, AT_ONCE]);
});

it('says nothing about a trial out of it', async () => {
	expect(await grantText(false)).toEqual([MEANS, AT_ONCE]);
});
