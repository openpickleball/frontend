/**
 * Go one step back in the browser's history, as the phone's back button does. The Simple score
 * check's own "go back" buttons use it for a step they pushed (frontend#760). Its own module so a
 * component test can stand in for the history.
 */
export function stepBack(): void {
	history.back();
}
