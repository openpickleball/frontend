/** The device's share menu, for any text and link. */

/** Whether this device has a share menu that takes the data. */
export function canShareData(data: ShareData): boolean {
	if (typeof navigator.share !== 'function') return false;
	return typeof navigator.canShare !== 'function' || navigator.canShare(data);
}

/** Open the share menu. False when it failed. Closing it is not a failure. */
export async function openShareMenu(data: ShareData): Promise<boolean> {
	try {
		await navigator.share(data);
		return true;
	} catch (error) {
		return error instanceof DOMException && error.name === 'AbortError';
	}
}
