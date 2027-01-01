import { navigating } from '$app/state';

/**
 * A component whose code loads after the page shows, or when it is first needed, so it is not in
 * the first download (frontend#863). `load()` never throws. The caller shows something when it says
 * false, because a dialog that never opens looks like a button that does nothing.
 *
 * A load can fail with no connection, or when a deploy replaced the files of the build that is
 * open. Once the app shell worker has its copy of the build, neither happens.
 */
export class Late<T> {
	/** The component, once its code is here. */
	current = $state.raw<T | null>(null);
	/** The last try failed. False again while a new one is out. */
	failed = $state(false);
	#load: () => Promise<{ default: T }>;
	#out: Promise<boolean> | null = null;

	constructor(load: () => Promise<{ default: T }>) {
		this.#load = load;
	}

	/** Load the code, unless it is here. A call while one is out joins it. True once it is here. */
	load(): Promise<boolean> {
		if (this.current) return Promise.resolve(true);
		this.#out ??= this.#try().finally(() => (this.#out = null));
		return this.#out;
	}

	async #try(): Promise<boolean> {
		this.failed = false;
		try {
			this.current = (await this.#load()).default;
			return true;
		} catch {
			this.failed = true;
			return false;
		}
	}

	/**
	 * Try again after a failure, from a press. Some browsers remember a file that failed until the
	 * page loads again, and so does a page of an old build, so a second failure with a connection
	 * reloads the page. It doesn't once the player has left that address or is on the way to another:
	 * the reload would lose what they typed there, or bring them back (frontend#993).
	 */
	async retry(reload: () => void = () => location.reload()): Promise<void> {
		const address = location.href;
		if (await this.load()) return;
		if (navigator.onLine && !navigating.to && location.href === address) reload();
	}
}
