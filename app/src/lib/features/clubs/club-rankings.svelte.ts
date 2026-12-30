import {
	RANKING_FORMATS,
	RankingFeed,
	listClubRankings,
	type KeptRanking,
	type RankingFormat
} from '#lib/features/rankings/index.js';

/** The rankings as the player left them, for Back and Forward: each format that had loaded. */
export type KeptRankings = Partial<Record<RankingFormat, KeptRanking>>;

/**
 * The rankings of a club's members (frontend#993), a list for each format, as the backend sends them.
 * A format is read once it is picked, and not again on the way back to it, because an account has 30 of
 * these reads a minute and 300 a day, together with the clubs' members and matches. A pick leaves the other
 * format's read out: it is counted already, and its answer is still wanted.
 */
export class ClubRankings {
	/** The format that shows. */
	format = $state<RankingFormat>('doubles');
	#newFeed: () => RankingFeed;
	#feeds: Record<RankingFormat, RankingFeed>;

	constructor(club: string, read: typeof listClubRankings = listClubRankings) {
		this.#newFeed = () => new RankingFeed((format, _area, offset) => read(club, format, offset));
		this.#feeds = $state.raw({ doubles: this.#newFeed(), singles: this.#newFeed() });
	}

	/** The list of the format that shows. */
	get feed(): RankingFeed {
		return this.#feeds[this.format];
	}

	/** Show a format, and read it unless it has loaded or is out. Never rejects. */
	async show(format: RankingFormat): Promise<void> {
		this.format = format;
		const { status } = this.feed;
		if (status === 'idle' || status === 'error') await this.feed.load(format);
	}

	/**
	 * Who is listed may have changed: read the format that shows again, with its rows there until then,
	 * and drop the other one, which is read once it is picked.
	 */
	changed(): void {
		const other = this.format === 'doubles' ? 'singles' : 'doubles';
		this.#feeds[other].cancel();
		this.#feeds = { ...this.#feeds, [other]: this.#newFeed() };
		if (this.feed.status !== 'idle') void this.feed.refresh();
	}

	/** Each format that has loaded. Null when none has. */
	get kept(): KeptRankings | null {
		const kept: KeptRankings = {};
		for (const format of RANKING_FORMATS) {
			const ranking = this.#feeds[format].kept;
			if (ranking) kept[format] = ranking;
		}
		return Object.keys(kept).length > 0 ? kept : null;
	}

	/** Have the kept lists again, with no read. `show` says which one shows. */
	restore(kept: KeptRankings): void {
		for (const format of RANKING_FORMATS) {
			const ranking = kept[format];
			if (ranking) this.#feeds[format].restore(ranking);
		}
	}

	/** Drop the answers that are out, such as when the page goes away. */
	cancel(): void {
		for (const format of RANKING_FORMATS) this.#feeds[format].cancel();
	}
}
