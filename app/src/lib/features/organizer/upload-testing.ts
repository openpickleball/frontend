/** Helpers for the tests of an Event's uploads: made-up summaries and voids. */
import type { UploadSummary, UploadVoid } from '#lib/domain/index.js';

export const FILE = 'F-MOCK-0001';

/** A checked file with two recorded rows, uploaded by another member, unless changed. */
export const uploadSummary = (overrides: Partial<UploadSummary> = {}): UploadSummary => ({
	code: FILE,
	status: 'done',
	error: null,
	createdAt: '2026-11-28T10:00:00Z',
	processedAt: '2026-11-28T10:00:05Z',
	recorded: 2,
	duplicates: 0,
	failed: 0,
	canReadReport: false,
	...overrides
});

/** The finished void of a file with four matches, unless changed. */
export const uploadVoid = (overrides: Partial<UploadVoid> = {}): UploadVoid => ({
	status: 'finished',
	total: 4,
	voided: 4,
	alreadyVoided: 0,
	refused: 0,
	correctedMatches: [],
	createdAt: '2026-12-12T12:00:00Z',
	finishedAt: '2026-12-12T12:00:09Z',
	...overrides
});
