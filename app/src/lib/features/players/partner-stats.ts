import type { OpenComponents } from '#lib/api/index.js';
import type { HeadToHead, PartnerStats, RecordPlayer, WinLossRecord } from './types.js';

export type PlayerPartnerStatsOut = OpenComponents['schemas']['PlayerPartnerStatsOut'];
export type HeadToHeadOut = OpenComponents['schemas']['HeadToHeadOut'];
type RecordOut = OpenComponents['schemas']['RecordOut'];
type ParticipantOut = OpenComponents['schemas']['ParticipantOut'];

function toRecord(dto: RecordOut): WinLossRecord {
	return { matchesPlayed: dto.matches_played, wins: dto.wins, losses: dto.losses };
}

function toPlayer(dto: ParticipantOut): RecordPlayer {
	return { code: dto.code, displayName: dto.display_name };
}

/** The partners the backend sent, in its order, with every record as sent. Nothing is added up. */
export function toPartnerStats(dto: PlayerPartnerStatsOut): PartnerStats {
	return {
		partners: dto.partners.map((item) => ({
			partner: toPlayer(item.partner),
			matchesPlayed: item.matches_played,
			wins: item.wins,
			losses: item.losses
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
