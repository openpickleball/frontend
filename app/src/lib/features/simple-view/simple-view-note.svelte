<script lang="ts">
	import { tick } from 'svelte';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { simpleView } from './simple-view.svelte.js';

	/**
	 * The note on the standard Home that offers Simple view (frontend#764). It shows only while
	 * `simpleView.noteShown`: offered, not on, and not dismissed on this device. No thanks stores
	 * that, and so does turning Simple view on anywhere, so it never comes back here.
	 */
	let {
		class: className
	}: {
		/** Space around the callout, from where the page places it. */
		class?: string;
	} = $props();

	async function noThanks() {
		simpleView.dismissNote();
		await tick();
		// Focus was on No thanks, which is gone: the page title takes it, or the main area.
		const main = document.getElementById('main');
		const target = main?.querySelector<HTMLElement>('h1') ?? main;
		if (!target) return;
		if (!target.hasAttribute('tabindex')) {
			// Only for now: a lasting tabindex would let a click on plain text take focus.
			target.setAttribute('tabindex', '-1');
			target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
		}
		target.focus();
	}
</script>

{#if simpleView.noteShown}
	<!-- An offer, not news: a named region, not Alert's polite status, so a screen reader does not
	     read it out on every visit to Home. -->
	<Alert
		class={className}
		role="region"
		aria-labelledby="simple-view-note-title"
		data-testid="simple-view-note"
	>
		<AlertTitle id="simple-view-note-title">Want bigger text and buttons?</AlertTitle>
		<AlertDescription>
			Simple view has bigger text, bigger buttons and fewer choices. You can go back to this view at
			any time.
		</AlertDescription>
		<!-- No icon, so the text and buttons have the full width: at 200% text on a 320px phone an
		     icon column leaves too little room. The buttons are 44px or more, and wrap their labels. -->
		<AlertAction class="mt-2 flex max-w-full flex-wrap gap-3">
			<Button
				size="sm"
				class="min-h-11 max-w-full whitespace-normal"
				onclick={() => void simpleView.turnOn()}
			>
				Turn on Simple view
			</Button>
			<Button
				variant="outline"
				size="sm"
				class="min-h-11 max-w-full whitespace-normal"
				onclick={noThanks}
			>
				No thanks
			</Button>
		</AlertAction>
	</Alert>
{/if}
