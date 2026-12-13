/**
 * A page past the end: the count says there are more disputes, but the page has none (one was
 * settled elsewhere before Older). It must say so and offer a way back, not "No disputes to
 * settle" with no pager, as the history and the Events list do.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch } from '../testing.js';
import OrganizerDisputes from './organizer-disputes.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerDisputes: vi.fn(),
	listOrganizerVoidDisputes: vi.fn(async () => ({ items: [], count: 0 }))
}));
const list = vi.mocked(services.listOrganizerDisputes);

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const disputed = (i: number) =>
	sampleMatch({
		code: buildCode('match', `7QK2H9WD3${'23456789ABCDEFGHJKMN'[i]}F`) as MatchCode,
		status: 'disputed',
		event: EVENT
	});

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: EVENT.organizer,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
	myCode.code = KIT;
	myCode.status = 'ready';
});
afterEach(() => session.reset());

it('says a page past the end has none, and goes back to the newest', async () => {
	const first = Array.from({ length: 20 }, (_, i) => disputed(i));
	list.mockImplementation(async (offset = 0) =>
		offset === 0 ? { items: first, count: 21 } : { items: [], count: 20 }
	);
	await render(OrganizerDisputes);
	const section = page.getByRole('region', { name: 'Disputes to settle' });
	await section.getByRole('button', { name: 'Older' }).click();
	await expect.element(section.getByText('There are no disputes on this page')).toBeVisible();
	await expect.element(section.getByText('No disputes to settle')).not.toBeInTheDocument();
	await section.getByRole('button', { name: 'Back to the newest' }).click();
	await expect
		.element(section.getByRole('list', { name: 'Disputes to settle' }).getByRole('link').first())
		.toBeVisible();
	expect(list).toHaveBeenLastCalledWith(0);
});
