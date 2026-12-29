// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	/** `false` in a `PUBLIC_API_MOCK=off` build, `true` otherwise (`vite.config.ts`). */
	const __API_MOCKS__: boolean;
	/** The `version` in `package.json`, set at build time (`vite.config.ts`). */
	const __APP_VERSION__: string;
	/** The short commit hash of the build, or `''` when unknown (`vite.config.ts`). */
	const __APP_COMMIT__: string;

	namespace App {
		// interface Error {}
		// interface Locals {}
		interface PageData {
			/**
			 * A player's or a club's link opened by a signed-out visitor: the welcome, with no nav
			 * (frontend#897, frontend#993).
			 */
			welcome?: boolean;
		}
		interface PageState {
			/** The step of the Simple score check on a match's page (frontend#760). */
			simpleCheck?: import('#lib/features/matches/simple-check.js').SimpleCheckStep;
			/** The step of the Simple record form (frontend#761). */
			simpleRecord?: import('#lib/features/simple-view/simple-record.js').SimpleRecordStep;
		}
		// interface Platform {}
	}
}

export {};
