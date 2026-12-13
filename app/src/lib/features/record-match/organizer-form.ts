import type { MatchInput } from '#lib/domain/index.js';
import type { OrganizerDraft } from './draft.js';
import type { Explain, OrganizerMode } from './form.svelte.js';
import type { SubmitResult } from './service.js';

/** The record form for an Event's organizer, who need not be in the match. */
export type OrganizerForm = OrganizerMode & {
	/** Where the form starts: the match it corrects, or an empty one. */
	draft: OrganizerDraft;
	/** What to know about the players, above their slots. */
	playerNotes: readonly string[];
	/** What saving does, under the button. */
	submitNote: string;
	/** Sends it. `reason` is empty for a new match. */
	send: (input: MatchInput, reason: string) => Promise<SubmitResult>;
	explain: Explain;
};
