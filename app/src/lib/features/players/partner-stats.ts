import type { OpenComponents } from '#lib/api/index.js';
import type {
	HeadToHead,
	PartnerStats,
	PartnershipResults,
	RecordPlayer,
	WinLossRecord
} from './types.js';

export type PlayerPartnerStatsOut = OpenComponents['schemas']['PlayerPartnerStatsOut'];
export type HeadToHeadOut = OpenComponents['schemas']['HeadToHeadOut'];
type RecordOut = OpenComponents['schemas']['RecordOut'];
type VersusExpectedOut = OpenComponents['schemas']['PartnershipVersusExpectedOut'];
type ParticipantOut = OpenComponents['schemas']['ParticipantOut'];

function toRecord(dto: RecordOut): WinLossRecord {
	return { matchesPlayed: dto.matches_played, wins: dto.wins, losses: dto.losses };
}

function toPlayer(dto: ParticipantOut): RecordPlayer {
	return { code: dto.code, displayName: dto.display_name };
}

function toResults(dto: VersusExpectedOut): PartnershipResults {
	return {
		averageDifference: dto.average_difference,
		matchesCompared: dto.matches_compared,
		needed: dto.needed,
		demonstration: dto.demonstration
	};
}

/** The partners the backend sent, in its order, with every record as sent. Nothing is added up. */
export function toPartnerStats(dto: PlayerPartnerStatsOut): PartnerStats {
	return {
		partners: dto.partners.map((item) => ({
			partner: toPlayer(item.partner),
			matchesPlayed: item.matches_played,
			wins: item.wins,
			losses: item.losses,
			// Left out when the backend leaves it out: another player's list, or the preview.
			...(item.versus_expected !== undefined && {
				versusExpected: item.versus_expected && toResults(item.versus_expected)
			})
		}))
	};
}

/** The head-to-head the backend sent, every record as sent. Nothing is added up. */
export function toHeadToHead(dto: Omit<HeadToHeadOut, 'code'>): HeadToHead {
	return {
		opponent: toPlayer(dto.opponent),
		overall: toRecord(dto.overall),
		singles: toRecord(dto.singles),
		doubles: toRecord(dto.doubles)
	};
}
