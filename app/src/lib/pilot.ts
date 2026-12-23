/**
 * Whether OPEN's pilot is open. The one switch for every word that changes with it: import it, never
 * copy it. It is off in every build, also with the API mocks. See "The pilot setting" in
 * `app/AGENTS.md` before turning it on.
 *
 * Import nothing here. The file is in no layer, so `ui`, `domain`, `features` and `routes` can all
 * read it.
 */
export const PILOT_OPEN: boolean = false;
