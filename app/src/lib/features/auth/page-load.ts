/**
 * Load an address in place of this page, from the server or from another site. The app's own router
 * can't open either. This is the only place the app leaves itself, so a test can stand in for it,
 * and the page left behind is not in the history.
 */
export function loadPage(address: string): void {
	window.location.replace(address);
}
