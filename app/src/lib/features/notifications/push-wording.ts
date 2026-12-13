/** The words of "Allow notifications on this device" in Settings (frontend#340). */
export const DEVICE_PUSH_COPY = {
	section: 'Notifications',
	label: 'Allow notifications on this device',
	description: 'Get a notice on this device when something happens to your matches.',
	blocked:
		"Your browser blocks notifications from OPEN. Allow them in the browser's site settings, then come back here.",
	iosInstall:
		'On iPhone and iPad, notifications work once OPEN is on your Home Screen. Tap Share, then Add to Home Screen, and open OPEN from there.',
	turnOnFailed: 'Notifications could not be turned on. Try again.',
	turnOffFailed: 'Notifications could not be turned off. Try again.'
} as const;
