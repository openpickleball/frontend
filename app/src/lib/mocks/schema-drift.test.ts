import { describe, expect, it } from 'vitest';
import openJson from '../api/schema/open.json?raw';
import {
	BEST_OF_VALUES,
	EVENT_KINDS,
	GAME_TARGETS,
	MATCH_FORMATS,
	MATCH_STATUSES,
	MY_VOID_DISPUTES,
	SCORING_TYPES,
	WIN_BY_VALUES,
	VOID_DISPUTE_RESULTS
} from '../domain/models';
import { MAX_SEPARATE_FROM } from '../domain/repeat-match';
import {
	RESULT_ROWS,
	RESULTS_FILE_STATUSES,
	RESULTS_LOCATION_MAX,
	UPLOAD_VOID_STATUSES
} from '../domain/results-file';
import {
	EVENTS_MAX_PAGE_SIZE,
	EVENTS_PAGE_SIZE,
	HISTORY_MAX_PAGE_SIZE,
	HISTORY_PAGE_SIZE,
	MAX_GAME_ENTRIES,
	MAX_TEAM_ENTRIES,
	CLUB_PICTURE_REPORT_REASONS,
	CLUB_REPORT_REASONS,
	ORGANIZER_REPORT_REASONS,
	PICTURE_REPORT_REASONS,
	DISPUTE_OUTCOMES,
	MY_MATCH_STATES,
	SEPARATE_FROM_CODE_MAX_LENGTH,
	SETTLE_REASON_MAX_LENGTH,
	VIEW_AS,
	VOID_RESOLUTIONS
} from './validation';
import { MEMBER_ROLES } from './fixtures';
import { CLUB_PLACE_MAX_LENGTH, ORGANIZER_NAME_MAX_LENGTH } from './validation';
import {
	RANKING_AREA_MAX_LENGTH,
	RANKING_DEPTH,
	RANKING_FORMATS,
	RANKING_PAGE_SIZE
} from './rankings';

// The domain and the mock copy the schema's enums and limits by hand, so both could drift from it
// together and still agree with each other. This pins them to the committed snapshot.
type Schema = { enum?: unknown[]; maxItems?: number; minLength?: number; maxLength?: number };
type Parameter = {
	name: string;
	description?: string;
	schema: { default?: number; maximum?: number; maxLength?: number };
};
const doc = JSON.parse(openJson) as {
	components: { schemas: Record<string, Schema & { properties?: Record<string, Schema> }> };
	paths: Record<string, { get?: { parameters?: Parameter[] } }>;
};
const schemas = doc.components.schemas;

describe('schema/open.json against the domain and the mock', () => {
	it.each([
		['MatchFormat', MATCH_FORMATS],
		['MatchStatus', MATCH_STATUSES],
		['ScoringType', SCORING_TYPES],
		['BestOf', BEST_OF_VALUES],
		['GameTarget', GAME_TARGETS],
		['MemberRole', MEMBER_ROLES],
		['EventKind', EVENT_KINDS],
		['ClubPictureReportReason', CLUB_PICTURE_REPORT_REASONS],
		['ClubReportReason', CLUB_REPORT_REASONS],
		['OrganizerReportReason', ORGANIZER_REPORT_REASONS],
		['PictureReportReason', PICTURE_REPORT_REASONS],
		['DisputeOutcome', DISPUTE_OUTCOMES],
		['ResultsFileStatus', RESULTS_FILE_STATUSES],
		['ResultRow', RESULT_ROWS],
		['ResultsFileVoidStatus', UPLOAD_VOID_STATUSES],
		['MyMatchState', MY_MATCH_STATES],
		['MyVoidDispute', MY_VOID_DISPUTES],
		['VoidDisputeResult', VOID_DISPUTE_RESULTS],
		['VoidResolution', VOID_RESOLUTIONS],
		['ViewAs', VIEW_AS]
	] as const)('%s lists the same values', (name, values) => {
		expect([...(schemas[name].enum ?? [])].sort()).toEqual([...values].sort());
	});

	it('pins the upload form fields to the domain', () => {
		const create = doc.paths['/api/v1/organizer/events/{code}/results-files'] as unknown as {
			post: {
				requestBody: {
					content: Record<
						string,
						{ schema: { properties: Record<string, Schema & { allOf?: Schema[] }> } }
					>;
				};
			};
		};
		const form = create.post.requestBody.content['multipart/form-data'].schema.properties;
		expect([...(form.game_target.allOf?.[0].enum ?? [])].sort()).toEqual([...GAME_TARGETS].sort());
		expect([...(form.win_by.allOf?.[0].enum ?? [])].sort()).toEqual([...WIN_BY_VALUES].sort());
		expect(form).toHaveProperty('score_cap');
		expect(form.location.maxLength).toBe(RESULTS_LOCATION_MAX);
	});

	it('limits the team and game lists as the mock does', () => {
		const { properties } = schemas.MatchCreateIn;
		expect(properties?.team_a.maxItems).toBe(MAX_TEAM_ENTRIES);
		expect(properties?.team_b.maxItems).toBe(MAX_TEAM_ENTRIES);
		expect(properties?.games.maxItems).toBe(MAX_GAME_ENTRIES);
	});

	it('limits the named reports as the app and the mock do', () => {
		const named = schemas.MatchSubmitIn.properties?.separate_from as Schema & { items: Schema };
		expect(named.maxItems).toBe(MAX_SEPARATE_FROM);
		expect(named.items.maxLength).toBe(SEPARATE_FROM_CODE_MAX_LENGTH);
	});

	it.each(['DisputeResolutionIn', 'DisputeCorrectionIn', 'VoidDisputeResolutionIn'])(
		'limits the reason of %s as the mock does',
		(name) => {
			const reason = schemas[name].properties?.reason;
			expect(reason?.minLength).toBe(1);
			expect(reason?.maxLength).toBe(SETTLE_REASON_MAX_LENGTH);
		}
	);

	it("limits a club's name and place as the mock does", () => {
		const { properties } = schemas.ClubCreateIn;
		expect(properties?.name.maxLength).toBe(ORGANIZER_NAME_MAX_LENGTH);
		expect(properties?.city.maxLength).toBe(CLUB_PLACE_MAX_LENGTH);
		expect(properties?.region.maxLength).toBe(CLUB_PLACE_MAX_LENGTH);
	});

	it('pages the match history as the mock does', () => {
		const params = doc.paths['/api/v1/players/{code}/matches'].get?.parameters ?? [];
		const limit = params.find((p) => p.name === 'limit')?.schema;
		expect(limit?.default).toBe(HISTORY_PAGE_SIZE);
		expect(limit?.maximum).toBe(HISTORY_MAX_PAGE_SIZE);
	});

	it('pages my matches as the mock does', () => {
		const params = doc.paths['/api/v1/me/matches'].get?.parameters ?? [];
		const limit = params.find((p) => p.name === 'limit')?.schema;
		expect(limit?.default).toBe(HISTORY_PAGE_SIZE);
		expect(limit?.maximum).toBe(HISTORY_MAX_PAGE_SIZE);
	});

	it('pages the organizer Events as the mock does', () => {
		const params = doc.paths['/api/v1/organizer/events'].get?.parameters ?? [];
		const limit = params.find((p) => p.name === 'limit')?.schema;
		expect(limit?.default).toBe(EVENTS_PAGE_SIZE);
		expect(limit?.maximum).toBe(EVENTS_MAX_PAGE_SIZE);
	});

	it('pages the rankings as the mock does', () => {
		// The schema gives the page size and the depth only in words, so pin the words.
		const params = doc.paths['/api/v1/rankings'].get?.parameters ?? [];
		const find = (name: string) => params.find((p) => p.name === name);
		expect(find('limit')?.description).toContain(`(${RANKING_PAGE_SIZE} by default)`);
		expect(find('offset')?.description).toContain(`(${RANKING_DEPTH} by default)`);
		expect(find('region')?.schema.maxLength).toBe(RANKING_AREA_MAX_LENGTH);
		expect(find('city')?.schema.maxLength).toBe(RANKING_AREA_MAX_LENGTH);
		expect([...(schemas.OfficialRatingFormat.enum ?? [])].sort()).toEqual(
			[...RANKING_FORMATS].sort()
		);
	});
});
