import { untrack } from 'svelte';
import { isAppError, toAppError, type AppErrorKind } from '#lib/api/index.js';
import { parsePlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import { previewQuery } from './preview.js';
import { fetchMyPlayer, isOwnPlayer, type ReadOptions } from './services.js';

export type PageOwnerDeps = {
	/** The code in the address, as typed. */
	code: () => string;
	/** Whether the page is a preview when it is yours. Only such a page waits for the answer. */
	asked: () => boolean;
	/** Your code, when the app knows it already. */
	known: () => string | null;
	/** The signed-in account. An answer holds for the account it was read for. */
	account: () => string | null;
	fetchMyPlayer: typeof fetchMyPlayer;
	isOwnPlayer: typeof isOwnPlayer;
};

/** What was read. A `player` answer holds for every page, the others for the page they name. */
type Found = { account: string | null } & (
	| { kind: 'player'; code: string | null }
	| { kind: 'not-yours'; page: string }
	| {
			kind: 'failed';
			page: string;
			asked: boolean;
			errorCode: string | null;
			errorKind: AppErrorKind;
	  }
);

const parsed = (code: string): string | null => {
	const result = parsePlayerCode(code);
	return result.ok ? result.value : null;
};

/**
 * Whose page a player page is: yours or another player's, and so whether it is the preview of what
 * other players see. It takes the code the app knows, or else reads your player (it never creates
 * one), or else, on a preview only, asks the backend with one preview read. When that fails too it
 * is `failed`, and the page must not guess. Everything here is worked out from the address as it is
 * now, so one page never takes the answer of another.
 */
export class PageOwner {
	#deps: PageOwnerDeps;
	#run = 0;
	#found = $state.raw<Found | null>(null);

	constructor(deps: PageOwnerDeps) {
		this.#deps = deps;
	}

	/** What was read, when it holds for this account and this page. */
	get #current(): Found | null {
		const found = this.#found;
		if (!found || found.account !== this.#deps.account()) return null;
		return found.kind === 'player' || found.page === this.#deps.code() ? found : null;
	}

	get status(): 'loading' | 'ready' | 'failed' {
		if (this.#deps.known() !== null) return 'ready';
		const found = this.#current;
		if (!found) return 'loading';
		if (found.kind !== 'failed') return 'ready';
		// A page that is no preview never asked the backend. The same page as a preview has to.
		return found.asked || !this.#deps.asked() ? 'failed' : 'loading';
	}

	/** What the page waits for before it reads anything: only a preview waits. */
	get held(): 'loading' | 'ready' | 'failed' {
		return this.#deps.asked() ? this.status : 'ready';
	}

	/** The code of the failure, such as `agreements_required`. Null otherwise. */
	get errorCode(): string | null {
		const found = this.#current;
		return this.status === 'failed' && found?.kind === 'failed' ? found.errorCode : null;
	}

	/** The kind of the failure: only `network` is about the connection. Null otherwise. */
	get errorKind(): AppErrorKind | null {
		const found = this.#current;
		return this.status === 'failed' && found?.kind === 'failed' ? found.errorKind : null;
	}

	/** Your code, or null while it is not known and with no player. */
	get viewer(): string | null {
		const found = this.#current;
		return this.#deps.known() ?? (found?.kind === 'player' ? found.code : null);
	}

	/** The page is yours. False while that is not known. */
	get own(): boolean {
		return this.viewer !== null && parsed(this.#deps.code()) === this.viewer;
	}

	/** The page is yours, shown as other players see it. */
	get preview(): boolean {
		return this.own && this.#deps.asked();
	}

	/** The page is yours, shown as you see it. */
	get yours(): boolean {
		return this.own && !this.#deps.asked();
	}

	/** What to send with each player read. */
	get viewAs(): ReadOptions['viewAs'] {
		return this.preview ? 'signed_in' : undefined;
	}

	/** `query` for a link to another page of this player, which stays in the preview. */
	query(query: string): string {
		return previewQuery(query, this.#deps.asked() && (this.own || this.status !== 'ready'));
	}

	/**
	 * Find out whose page it is. Never rejects. A newer call or `cancel()` drops a late answer. It
	 * joins a read of your player that is out, unless `fresh`.
	 */
	async find({ fresh = false }: { fresh?: boolean } = {}): Promise<void> {
		const run = ++this.#run;
		const account = this.#deps.account();
		const page = this.#deps.code();
		const asked = this.#deps.asked();
		let found: Found;
		try {
			const player = await this.#deps.fetchMyPlayer({ fresh });
			found = { account, kind: 'player', code: player === 'none' ? null : player.code };
		} catch (cause) {
			if (run !== this.#run) return;
			try {
				if (!asked) throw cause;
				found = (await this.#deps.isOwnPlayer(page))
					? { account, kind: 'player', code: parsed(page) }
					: { account, kind: 'not-yours', page };
			} catch (error) {
				const errorCode = isAppError(error) ? error.code : null;
				const errorKind = toAppError(error).kind;
				found = { account, kind: 'failed', page, asked, errorCode, errorKind };
			}
		}
		if (run === this.#run) this.#found = found;
	}

	/** Ask again after a failure. Does nothing while a sign out is pending: the failure stays. */
	async retry(): Promise<void> {
		if (session.signOutPending) return;
		this.#found = null;
		await this.find({ fresh: true });
	}

	/** Drop answers still in flight. */
	cancel(): void {
		this.#run++;
	}
}

/**
 * The `PageOwner` of a route's page. Call it while the route component initialises. It looks again
 * when the page, the account or the code the app knows changes. During a sign out, and after one that
 * is not confirmed, it reads nothing, and looks again if the player is still signed in.
 */
export function pageOwner({ code, asked }: Pick<PageOwnerDeps, 'code' | 'asked'>): PageOwner {
	const known = () => myCode.code;
	const account = () => session.email;
	const owner = new PageOwner({ code, asked, known, account, fetchMyPlayer, isOwnPlayer });
	$effect(() => {
		void [code(), asked(), known(), account()];
		if (session.signOutPending) return;
		untrack(() => {
			if (owner.status === 'loading') void owner.find();
		});
		return () => owner.cancel();
	});
	return owner;
}
