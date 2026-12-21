<script lang="ts">
	import { COOKIES_URL, NEW_TAB, PRIVACY_URL, TERMS_URL } from '#lib/ui/legal.js';

	/** Where the app's source code lives. AGPL-3.0-or-later asks a hosted version to link to it. */
	const SOURCE_URL = 'https://github.com/openpickleball/frontend';

	let {
		bare = false,
		simple = false
	}: {
		/** No tab bar (the account pages), so there is nothing to clear at the bottom. */
		bare?: boolean;
		/**
		 * The Simple layout (frontend#764): the text in `text-muted`, for 7 to 1, and each link at
		 * least 44px high. The standard footer stays as it is.
		 */
		simple?: boolean;
	} = $props();

	const link = $derived([
		'text-muted underline underline-offset-2 hover:text-secondary',
		simple && 'inline-flex min-h-11 items-center'
	]);
</script>

<!-- Every page, signed in or out. With the tab bar it clears the bar and the home indicator. -->
<footer
	class={[
		'mx-auto w-full max-w-[calc(var(--container-2xl)+2*var(--spacing-gutter))] pr-[max(var(--spacing-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-gutter),env(safe-area-inset-left))]',
		bare ? 'pb-12' : 'pb-[calc(var(--tabbar-height)+24px+env(safe-area-inset-bottom))] lg:pb-12'
	]}
>
	<p class={['border-t border-line pt-6 text-sm', simple ? 'text-muted' : 'text-faint']}>
		OpenPB is open-source software under the AGPL-3.0-or-later license.
		<a href={SOURCE_URL} target="_blank" rel="noopener" class={link}>
			View the source code<span class="sr-only">{NEW_TAB}</span>
		</a>
	</p>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- off-site openpb.org pages, resolve() is for app routes -->
	<p class="mt-2 flex flex-wrap gap-x-4 text-sm">
		<a href={TERMS_URL} target="_blank" rel="noopener" class={link}>
			Terms<span class="sr-only">{NEW_TAB}</span>
		</a>
		<a href={PRIVACY_URL} target="_blank" rel="noopener" class={link}>
			Privacy<span class="sr-only">{NEW_TAB}</span>
		</a>
		<a href={COOKIES_URL} target="_blank" rel="noopener" class={link}>
			Cookies<span class="sr-only">{NEW_TAB}</span>
		</a>
	</p>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</footer>
