/**
 * The mock took a results file for an Event that ended more than 30 days ago. The backend's
 * `create_results_file` answers 409 `change_window_closed`, after the size check and in the
 * organizer's trial too, and stores nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RESULTS_FILE_MAX_BYTES } from '../domain/results-file';
import { DAY_AFTER, LAST_DAY, LEAGUE, adminWithTwoFactor, signedIn } from './event-matches-testing';
import { MANAGER_EMAIL } from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DAY_AFTER });
});
afterEach(() => {
	vi.useRealTimers();
});

async function upload(email: string, text = 'matchType\n') {
	const api = await signedIn(email);
	const form = new FormData();
	form.set('file', new Blob([text]), 'results.csv');
	const { response, error } = await api.open.POST('/api/v1/organizer/events/{code}/results-files', {
		params: { path: { code: LEAGUE } },
		body: { file: 'results.csv' },
		bodySerializer: () => form
	});
	return [response.status, (error as { code?: string } | undefined)?.code];
}

describe('an upload after the 30 days', () => {
	it('is refused, in the trial too, and stores nothing', async () => {
		const before = mockStore.state.resultsFiles?.length ?? 0;
		expect(await upload(adminWithTwoFactor())).toEqual([409, 'change_window_closed']);
		// The manager's membership is in the organizer's trial.
		expect(await upload(MANAGER_EMAIL)).toEqual([409, 'change_window_closed']);
		expect(mockStore.state.resultsFiles?.length ?? 0).toBe(before);
	});

	it('is still told first that a file is too large', async () => {
		const large = 'x'.repeat(RESULTS_FILE_MAX_BYTES + 1);
		expect((await upload(adminWithTwoFactor(), large))[0]).toBe(413);
	});

	it('is taken on the last of the 30 days', async () => {
		vi.setSystemTime(LAST_DAY);
		expect((await upload(adminWithTwoFactor()))[0]).toBe(202);
	});
});
