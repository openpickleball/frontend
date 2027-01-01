/**
 * OPEN runs only in a tab of its own, never in a frame on another page. The host can't send the
 * header for this (see "Hosting on App Platform" in README.md), so the app checks for itself.
 *
 * `init` in `hooks.client.ts` asks first, and SvelteKit waits for it before it opens a page. The
 * check is there and not in a script file of its own, so the app can't start without it.
 */
export function isFramed(page: Pick<Window, 'self' | 'top'>): boolean {
	return page.top !== page.self;
}

/** What a frame shows in place of the app. The link opens Home, with nothing of this address. */
export function showFramed(document: Document): void {
	const title = document.createElement('h1');
	title.className = 'page-title';
	title.textContent = 'OPEN needs its own tab';

	const reason = document.createElement('p');
	reason.className = 'max-w-md';
	reason.textContent = "To keep your account safe, OPEN doesn't work inside another page.";

	const link = document.createElement('a');
	link.className = 'underline underline-offset-4';
	link.href = '/';
	link.target = '_blank';
	link.rel = 'noopener noreferrer';
	link.textContent = 'Open OPEN in a new tab';

	const main = document.createElement('main');
	main.className = 'grid justify-items-start gap-4 p-8';
	main.append(title, reason, link);
	document.body.replaceChildren(main);
}
