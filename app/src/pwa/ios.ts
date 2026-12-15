/**
 * Whether the browser is on an iPhone, iPad or iPod (frontend#682). The install offer
 * (`install.ts`) and the device push switch (`device-push.svelte.ts`) both ask, so one rule
 * lives here. Pure, so it is tested in node (`ios.test.ts`).
 */

/** iOS, including iPadOS, which says it is a Mac and only has touch points to tell it apart. */
export function isIos(userAgent: string, maxTouchPoints: number): boolean {
	if (/iPhone|iPad|iPod/.test(userAgent)) return true;
	return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}
