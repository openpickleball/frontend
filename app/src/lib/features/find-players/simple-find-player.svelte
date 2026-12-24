<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import SearchIcon from '@lucide/svelte/icons/search';
	import UserIcon from '@lucide/svelte/icons/user';
	import { onDestroy, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { ROUTES, type PlayerCode } from '#lib/domain/index.js';
	import { formatRating, hintPlayerName, myCode } from '#lib/features/players/index.js';
	import { DEMONSTRATION_LABEL, DEMONSTRATION_TEXT } from '#lib/ui/demonstration-badge/index.js';
	import { ReliabilityMeter } from '#lib/ui/reliability-meter/index.js';
	import { SimpleButton, SimpleNotice, SimplePage, SimpleTextField } from '#lib/ui/simple/index.js';
	import { INVITE_HELP } from './invite.svelte.js';
	import { lookupPlayer } from './lookup.js';
	import { PlayerSearch } from './player-search.svelte.js';
	import {
		MIN_SEARCH_LENGTH,
		looksLikeCode,
		searchPlayers,
		type PlayerHit,
		type SearchFn,
		type SearchOptions,
		type SearchResult
	} from './search.js';
	import {
		CODE_PARTIAL,
		SHORT_SEARCH,
		SIMPLE_CODE_NOT_FOUND,
		foundText,
		placeText
	} from './simple-find-player.js';
	import SimpleInvite from './simple-invite.svelte';

	let {
		query,
		onsearch,
		search = searchPlayers,
		lookup = lookupPlayer
	}: {
		/** The text in the address (`?q=`). The page searches it whenever it changes. */
		query: string;
		/** Search was pressed with new text. The route puts it in the address. */
		onsearch: (text: string) => void;
		/** The name search. Tests pass a stand-in. */
		search?: SearchFn;
		/** The lookup of a whole OPEN code. Tests pass a stand-in. */
		lookup?: (code: PlayerCode, options?: SearchOptions) => Promise<SearchResult>;
	} = $props();

	// No wait for a pause: the page searches only when Search is pressed.
	// svelte-ignore state_referenced_locally
	const finder = new PlayerSearch({
		search,
		delay: 0,
		code: {
			looksLike: looksLikeCode,
			lookup,
			partial: CODE_PARTIAL,
			notFound: SIMPLE_CODE_NOT_FOUND
		}
	});
	onDestroy(() => finder.clear());

	let text = $state(untrack(() => query));
	let shortError = $state('');
	// The text of a press, which waits for its own answer, then moves focus to it. The route changes
	// the address only once its navigation is done, so the answer is the one for this text, after
	// the address has it. A page opened from the address moves no focus.
	let pressed = $state<string | null>(null);
	let field = $state<HTMLInputElement | null>(null);
	let heading = $state<HTMLHeadingElement | null>(null);

	// The address is the search: opening the page, Back and a press all come through here.
	// A new address ends the last press's error, and its wait unless it is this press's text.
	$effect(() => {
		const current = query;
		untrack(() => {
			text = current;
			shortError = '';
			if (pressed !== current.trim()) pressed = null;
			finder.query(current);
		});
	});

	const busy = $derived(finder.pending || finder.status === 'loading');
	const failure = $derived(
		!busy && ['empty', 'throttled', 'error', 'hint'].includes(finder.status) ? finder.message : ''
	);
	const error = $derived(shortError || failure);
	// Typing searches nothing here, so the invite is only for the text that was searched.
	const invites = $derived(finder.nameNotFound && text.trim() === query.trim());
	const hits = $derived(finder.items);
	const doubles = (hit: PlayerHit) => hit.ratings?.find((one) => one.format === 'doubles') ?? null;
	// One notice, and only over a Doubles rating that is shown.
	const demonstration = $derived(hits.some((hit) => doubles(hit)?.demonstration));

	$effect(() => {
		if (pressed === null || query.trim() !== pressed || busy || finder.status === 'idle') return;
		const settled = finder.status;
		untrack(() => {
			pressed = null;
			void tick().then(() => {
				if (settled === 'results') heading?.focus();
				else if (failure) field?.focus();
			});
		});
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const typed = text.trim();
		if (typed.length < MIN_SEARCH_LENGTH) {
			// The last search goes with its results and any answer on the way, so the field and the
			// list agree. Short text drops them; a wait after too many searches stays, with its search
			// again for the text of a later press.
			pressed = null;
			finder.query('');
			shortError = SHORT_SEARCH;
			await tick();
			field?.focus();
			return;
		}
		shortError = '';
		pressed = typed;
		if (typed === query.trim()) finder.query(typed);
		else onsearch(typed);
	}
</script>

<SimplePage title="Find a player">
	<form role="search" novalidate class="grid min-w-0 gap-4" onsubmit={submit}>
		<SimpleTextField
			label="Name or OPEN Code"
			hint="Type part of a name, or an OPEN Code."
			type="search"
			{error}
			bind:value={text}
			bind:ref={field}
			autocomplete="off"
			autocapitalize="words"
			spellcheck="false"
			enterkeyhint="search"
		/>
		<SimpleButton type="submit" variant="filled" icon={SearchIcon}>Search</SimpleButton>
		<!-- Always in the page, so a screen reader hears each change of it. -->
		<p role="status" aria-live="polite" class="text-muted">
			{busy ? 'Searching…' : invites ? INVITE_HELP.search : ''}
		</p>
	</form>

	{#if invites}<SimpleInvite />{/if}

	{#if hits.length > 0}
		<!-- While a search runs, the old results that still fit the text may stay, but they are not
			an answer, so there is no count until it comes. -->
		<section class="grid min-w-0 gap-8" aria-labelledby={busy ? undefined : 'simple-found'}>
			{#if !busy}
				<h2
					id="simple-found"
					bind:this={heading}
					tabindex="-1"
					class="text-2xl font-semibold outline-none"
				>
					{foundText(hits.length)}
				</h2>
			{/if}
			{#if demonstration}
				<SimpleNotice title={DEMONSTRATION_LABEL}><p>{DEMONSTRATION_TEXT}</p></SimpleNotice>
			{/if}
			<ul class="grid gap-4">
				{#each hits as hit (hit.code)}
					{const rating = $derived(doubles(hit))}
					{const place = $derived(placeText(hit))}
					<li>
						<SimpleButton
							icon={UserIcon}
							href={resolve(ROUTES.player, { code: hit.code })}
							onclick={() => hintPlayerName(hit.code, hit.name)}
						>
							<!-- A name or place can be one long word: it may break anywhere, so it never widens
								the page. Like the button's label, the text is at least its widest line (the
								rating and its level), and the chevron moves under it before that breaks. -->
							<span class="flex flex-wrap items-center gap-3 wrap-anywhere">
								<span class="grid grow basis-0 gap-1">
									<!-- The "You" mark is read as "Name, You", as in the standard rows. -->
									<span class="font-semibold">
										{hit.name}{#if myCode.status === 'ready' && myCode.code === hit.code}<span
												class="font-normal text-muted"
												data-testid="you-marker"
											>
												<span class="sr-only">,</span> You
											</span>{/if}
									</span>
									{#if place}<span class="font-normal text-muted">{place}</span>{/if}
									{#if rating}
										<span class="flex flex-wrap items-center gap-x-3 gap-y-1 font-normal">
											<span>Doubles</span>
											<span class="font-semibold tabular-nums">{formatRating(rating.value)}</span>
											<ReliabilityMeter
												level={rating.reliabilityLevel}
												strong
												class="text-simple"
											/>
										</span>
									{/if}
								</span>
								<ChevronRightIcon aria-hidden="true" />
							</span>
						</SimpleButton>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</SimplePage>
