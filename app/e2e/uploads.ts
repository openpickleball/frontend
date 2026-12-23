import type { Page } from '@playwright/test';
import { EVENT_MATCH, ORGANIZER_EMAIL, PLAYERS } from '../src/lib/mocks/fixtures';
import { buildCode } from '../src/lib/domain/codes';
import type { MockResultsFile } from '../src/lib/mocks/results-files';
import type { MockMatch, MockState } from '../src/lib/mocks/store';

/** The made-up league, and a results file of it that `seedUpload` adds. */
export const LEAGUE = '/organizer/events/E-SEED-0001';
export const FILE = 'F-MOCK-0100';
export const UPLOAD = `${LEAGUE}/uploads/${FILE}`;
/** A day on which the league's matches can change (until 2027-01-13). */
export const DURING = new Date('2026-12-12T12:00:00Z');

export const uploadedMatch = (n: number) => buildCode('match', `B${String(n).padStart(10, '0')}`);

type Seed = {
	matches: (Partial<MockMatch> & { code: string })[];
	failed?: number;
	duplicates?: number;
	uploader?: string;
};

/**
 * Puts a results file in the mock's league: its matches in file order, each Bea and Oren over Kit
 * and Nell unless it says otherwise, then duplicate rows and failed ones. Load a page after it.
 */
export async function seedUpload(
	page: Page,
	{ matches, failed = 0, duplicates = 0, uploader = ORGANIZER_EMAIL }: Seed
) {
	const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
	const base = {
		format: 'doubles',
		status: 'confirmed',
		playedOn: '2026-11-18',
		bestOf: 3,
		scoringType: 'side_out',
		gameTarget: 11,
		teamA: [code('bea'), code('oren')],
		teamB: [code('kit'), code('nell')],
		games: [
			{ a: 11, b: 6 },
			{ a: 11, b: 8 }
		],
		submittedBy: ORGANIZER_EMAIL,
		createdAt: '2026-11-18T18:00:00Z',
		decisions: [],
		resultsFile: FILE
	};
	const rows = [
		...matches.map((match) => ({ result: 'recorded', match: match.code, issues: [] })),
		...Array.from({ length: duplicates }, () => ({
			result: 'duplicate',
			match: null,
			issues: [{ columns: [], code: 'duplicate_match', message: 'Already submitted.' }]
		})),
		...Array.from({ length: failed }, () => ({
			result: 'failed',
			match: null,
			issues: [
				{ columns: ['date'], code: 'invalid_date', message: 'Enter the date as YYYY-MM-DD.' },
				{
					columns: ['teamAGame1', 'teamBGame1'],
					code: 'tie',
					message: 'A game cannot end in a tie.'
				}
			]
		}))
	].map((row, index) => ({ ...row, row: index + 2, sequence: index + 1, warnings: [] }));
	const file = {
		code: FILE,
		event: 'E-SEED-0001',
		uploader,
		gameTarget: 11,
		location: '',
		createdAt: '2026-11-20T10:00:00Z',
		processedAt: '2026-11-20T10:00:05Z',
		reads: 2,
		status: 'done',
		error: null,
		rows,
		recorded: matches.map((match) => ({ key: match.code, match: match.code }))
	} as unknown as MockResultsFile;
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		({ file, added, inLeague }) => {
			type Edit = { edit: (change: (state: MockState) => void) => void };
			(window as unknown as { __openMock: Edit }).__openMock.edit((state) => {
				const league = state.matches.find((m) => m.code === inLeague)!;
				let seq = Math.max(...state.matches.map((m) => m.seq));
				for (const match of added) {
					state.matches.push({ ...match, seq: ++seq, event: league.event, club: league.club });
				}
				(state.resultsFiles ??= []).push(file);
			});
		},
		{
			file,
			added: matches.map((match) => ({ ...base, ...match }) as unknown as MockMatch),
			inLeague: buildCode('match', EVENT_MATCH)
		}
	);
}
