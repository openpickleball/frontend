import { onDestroy, onMount } from 'svelte';
import { startRoundTrip } from './provider-sign-in.js';

/** The page is still here this long after the form went: let the player try again. */
const STILL_HERE_MS = 5_000;

/**
 * One round trip to a provider at a time, for a component with buttons for it. Call while the
 * component initializes. `busy` is the provider the player is leaving for, until the page comes back
 * (the browser can keep it, buttons and all) or is still here after a while.
 */
export function createRoundTrip(process: 'login' | 'connect', next: () => string | null) {
	let busy = $state<string | null>(null);
	let mounted = true;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function release() {
		clearTimeout(timer);
		busy = null;
	}

	onMount(() => {
		const back = (event: PageTransitionEvent) => {
			if (event.persisted) release();
		};
		window.addEventListener('pageshow', back);
		return () => window.removeEventListener('pageshow', back);
	});
	onDestroy(() => {
		mounted = false;
		clearTimeout(timer);
	});

	return {
		get busy() {
			return busy;
		},
		/**
		 * Leave for `provider`, after `before`, which stops it with false or a throw. Throws when it
		 * could not start.
		 */
		async start(provider: string, before: () => Promise<boolean> = async () => true) {
			if (busy !== null) return;
			busy = provider;
			try {
				if (!(await before()) || !mounted) return release();
				await startRoundTrip(provider, { process, next: next(), wanted: () => mounted });
			} catch (cause) {
				release();
				throw cause;
			}
			if (mounted) timer = setTimeout(release, STILL_HERE_MS);
		}
	};
}
