/**
 * A short name for the device behind a session, read from its user agent, such as "Firefox on
 * Windows". Display only: a user agent is whatever the client sent, so this never decides
 * anything. Null when neither the browser nor the system can be read.
 */

/** Checked in order: browsers built on Chrome say "Chrome" too, so they come first. */
const BROWSERS: readonly [RegExp, string][] = [
	[/\bEdg(?:e|A|iOS)?\//, 'Edge'],
	[/\bOPR\/|\bOpera\b/, 'Opera'],
	[/\bSamsungBrowser\//, 'Samsung Internet'],
	[/\bFirefox\/|\bFxiOS\//, 'Firefox'],
	[/\bChrome\/|\bCriOS\//, 'Chrome'],
	[/\bVersion\/[\d.]+.*\bSafari\//, 'Safari']
];

/** iPhone and iPad say "like Mac OS X", so they come before macOS. */
const SYSTEMS: readonly [RegExp, string][] = [
	[/\biPhone\b/, 'iPhone'],
	[/\biPad\b/, 'iPad'],
	[/\bAndroid\b/, 'Android'],
	[/\bWindows\b/, 'Windows'],
	[/\bCrOS\b/, 'ChromeOS'],
	[/\bMacintosh\b|\bMac OS X\b/, 'macOS'],
	[/\bLinux\b/, 'Linux']
];

function first(text: string, list: readonly [RegExp, string][]): string | null {
	return list.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

export function describeUserAgent(userAgent: string): string | null {
	const text = userAgent.trim();
	if (!text) return null;
	const browser = first(text, BROWSERS);
	const system = first(text, SYSTEMS);
	if (browser && system) return `${browser} on ${system}`;
	if (browser) return browser;
	if (system) return `A browser on ${system}`;
	return null;
}
