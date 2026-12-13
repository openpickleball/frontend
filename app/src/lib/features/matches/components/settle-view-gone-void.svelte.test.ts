import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import * as record from '#lib/features/record-match/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch, voidedMatch } from '../testing.js';
import SettleView from './settle-view.svelte';

// After a 409 the correction page says that the dispute is over. Its title keeps saying what the
// member was doing, although the match is gone from the lists and from the cache.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn()
}));
vi.mock('#lib/features/record-match/service.js', async (importOriginal) => ({
	...(await importOriginal<typeof record>()),
	correctDisputedMatch: vi.fn(),
	correctDisputedVoid: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const VOID = voidedMatch(
	{ open: true, endsOn: '2027-01-11', canDisputeUntil: null },
	{ viewerSide: null, event: EVENT }
);
const DISPUTED = sampleMatch({ status: 'disputed', event: EVENT });
const conflict = new AppError({
	kind: 'conflict',
	status: 409,
	code: 'conflict',
	message: 'No.',
	fields: {}
});

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => (session.email ? `${session.email}|${KIT}` : null));
	session.apply({ status: 'signed_in', email: 'a@example.com' });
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
	mocked.findOrganizerDispute.mockResolvedValue(null);
	mocked.findOrganizerVoidDispute.mockResolvedValue(null);
	vi.mocked(record.correctDisputedMatch).mockRejectedValue(conflict);
	vi.mocked(record.correctDisputedVoid).mockRejectedValue(conflict);
});
afterEach(() => session.reset());

describe('SettleView once the dispute is over', () => {
	it.each([
		{
			name: 'a void',
			match: VOID,
			title: 'Record the right result',
			gone: 'This void is no longer disputed, so there is nothing to settle.'
		},
		{
			name: 'a match',
			match: DISPUTED,
			title: 'Correct the score',
			gone: 'This match is no longer disputed, so there is nothing to settle.'
		}
	])('keeps its title and its place in the trail for $name', async ({ match, title, gone }) => {
		const list = match === VOID ? mocked.findOrganizerVoidDispute : mocked.findOrganizerDispute;
		list.mockResolvedValueOnce(match);
		matchCache.remember(match);
		await render(SettleView, { code: match.code });
		const heading = page.getByRole('heading', { level: 1 });
		await expect.element(heading).toHaveTextContent(title);
		await page.getByRole('textbox', { name: 'Reason' }).fill('Checked.');
		await page.getByRole('button', { name: 'Save the correction' }).click();

		await expect.element(page.getByText(gone)).toHaveFocus();
		await expect.element(heading).toHaveTextContent(title);
		await expect
			.element(page.getByRole('navigation', { name: 'Breadcrumb' }).getByText(title))
			.toBeInTheDocument();
	});
});
