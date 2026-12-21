<script lang="ts">
	/**
	 * The main area (`main#main`) takes focus only for the skip link. With a lasting `tabindex`, a
	 * click on plain text, or on a button in Safari, would put focus on it. SvelteKit focuses the
	 * target after this, but on a second use only if the target can take focus.
	 */
	function focusMain(event: MouseEvent) {
		const main = document.getElementById('main');
		// Another tab or window opens: nothing moves here.
		if (!main || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		main.tabIndex = -1;
		main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
		main.focus({ preventScroll: true });
	}
</script>

<!--
	The skip link replaces this page's history entry. A second entry would stay behind when a link page
	(features/linking) or an invite replaces its own, with the link request or the invite's
	key still in its address.
-->
<a
	href="#main"
	data-sveltekit-replacestate
	onclickcapture={focusMain}
	class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-secondary focus:px-5 focus:py-2.5 focus:text-primary"
>
	Skip to content
</a>
