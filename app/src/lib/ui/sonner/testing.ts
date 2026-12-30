/**
 * Waits for a toast, for tests. Its slide needs the browser to draw frames and its removal needs a
 * timer, and both come late on a busy machine. So these wait for the thing itself, and not with
 * `vi.waitFor`, which gives up after 1 second of real time (frontend#1023).
 */

/** Until the toast has stopped moving. */
export async function stopped(toast: HTMLElement): Promise<void> {
	// One that keeps its last frame stays in the list after its end.
	const running = () => toast.getAnimations().filter((one) => one.playState !== 'finished');
	// The end of one can start another.
	for (let moving = running(); moving.length > 0; moving = running()) {
		await Promise.allSettled(moving.map((animation) => animation.finished));
	}
}

/** Until no toast is left in the page, after `toast.dismiss()`. */
export function allGone(): Promise<void> {
	return new Promise((resolve) => {
		const look = () => {
			if (document.querySelector('[data-sonner-toast]')) return;
			changes.disconnect();
			resolve();
		};
		const changes = new MutationObserver(look);
		changes.observe(document.body, { childList: true, subtree: true });
		look();
	});
}
