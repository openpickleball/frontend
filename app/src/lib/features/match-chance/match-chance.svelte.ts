import { toAppError, type AppError } from '#lib/api/index.js';
import {
	chanceAvailable,
	fetchMatchChance,
	type ChanceAvailable,
	type ChanceQuestion,
	type MatchChance
} from './services.js';

export type ChanceDeps<Question = ChanceQuestion, Answer = MatchChance> = {
	fetch: (question: Question) => Promise<Answer>;
	available: ChanceAvailable;
};

/** `opening` until it is known whether estimates are on. `off` is for good. */
export type ChanceStatus = 'opening' | 'idle' | 'checking' | 'ready' | 'failed' | 'off';

/**
 * One question and its answer, in memory only: about a match, even teams or a score. An answer
 * belongs to the question it was asked for: `follow` drops it, a late one too, once the form asks
 * another one.
 */
export class EstimateCheck<Question, Answer> {
	status = $state<ChanceStatus>('opening');
	chance = $state.raw<Answer | null>(null);
	error = $state.raw<AppError | null>(null);

	readonly #own: string;
	readonly #deps: ChanceDeps<Question, Answer>;
	#run = 0;
	#asked = '';

	constructor(own: string, deps: ChanceDeps<Question, Answer>) {
		this.#own = own;
		this.#deps = deps;
	}

	/** Find out whether estimates are on. Not knowing opens the form: a question then tells. */
	async open(): Promise<void> {
		const run = ++this.#run;
		const answer = await this.#deps.available(this.#own);
		if (run === this.#run) this.status = answer === 'off' ? 'off' : 'idle';
	}

	/** Ask about these players. False when the answer was dropped. Never rejects. */
	async ask(question: Question): Promise<boolean> {
		const run = ++this.#run;
		this.#asked = JSON.stringify(question);
		this.chance = null;
		this.error = null;
		this.status = 'checking';
		try {
			const chance = await this.#deps.fetch(question);
			if (run !== this.#run) return false;
			this.chance = chance;
			this.status = 'ready';
		} catch (cause) {
			const error = toAppError(cause);
			// The same 404 says that a player can't be found and that estimates were turned off.
			const off =
				run === this.#run &&
				error.status === 404 &&
				(await this.#deps.available(this.#own, { fresh: true })) === 'off';
			if (run !== this.#run) return false;
			this.error = off ? null : error;
			this.status = off ? 'off' : 'failed';
		}
		return true;
	}

	/** What the form asks now, or null for nothing yet. Anything asked about something else goes. */
	follow(question: Question | null): void {
		if (this.status === 'opening' || this.status === 'off') return;
		if (JSON.stringify(question) === this.#asked) return;
		this.stop();
		this.#asked = '';
		this.chance = null;
		this.error = null;
		this.status = 'idle';
	}

	/** Drop what is still to come: the page is left, or its account has gone. */
	stop(): void {
		this.#run++;
	}
}

/** The check of Check your chance. */
export class ChanceCheck extends EstimateCheck<ChanceQuestion, MatchChance> {
	constructor(
		own: string,
		deps: ChanceDeps = {
			fetch: (question) => fetchMatchChance(question),
			available: chanceAvailable
		}
	) {
		super(own, deps);
	}
}
