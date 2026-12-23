<script module lang="ts">
	/** Under a code no active player has. The backend doesn't say if it is a typo or a closed account. */
	const NOT_FOUND_NOTE = "We couldn't find a player with this code. Check it with them.";
</script>

<script lang="ts">
	import XIcon from '@lucide/svelte/icons/x';
	import { onDestroy, tick, untrack } from 'svelte';
	import { CODE_INPUT_MAX_LENGTH, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
	import * as Combobox from '#lib/ui/combobox/index.js';
	import { FieldDescription, FieldError, fieldA11y } from '#lib/ui/field/index.js';
	import { Input } from '#lib/ui/input/index.js';
	import { PlayerSearch } from '../player-search.svelte.js';
	import {
		INVITE_HELP,
		InviteFriend,
		MIN_SEARCH_LENGTH,
		looksLikeCode,
		searchPlayers,
		type PlayerHit,
		type SearchFn
	} from '#lib/features/find-players/index.js';

	let {
		id,
		label,
		placeholder = 'Name or P-XXXX-XXXX',
		code,
		name = '',
		notFound = false,
		text = $bindable(''),
		error = '',
		locked = false,
		fixed = false,
		invite = false,
		exclude = [],
		search = searchPlayers,
		oncommit,
		onpick,
		onremove
	}: {
		/** Id of the field. A chip's remove button takes the same id, so an error link finds either. */
		id: string;
		/** What a screen reader hears for the box, such as "Your partner's OPEN code". */
		label: string;
		placeholder?: string;
		/** The checked code, once there is one. It shows as a chip. */
		code: PlayerCode | null;
		/** The player's name, once it is known. The chip leads with it. */
		name?: string;
		/** No active player has the code: a note says so, unless there is an error. */
		notFound?: boolean;
		/** What is typed, until it becomes a chip. */
		text?: string;
		error?: string;
		/** The player's own code: shown as "You", with nothing to remove. */
		locked?: boolean;
		/** A player who can't be changed here, such as in a correction: no remove button. */
		fixed?: boolean;
		/** Offer to invite a friend when nobody has the name: a player's own new match only. */
		invite?: boolean;
		/** Codes to leave out of the search results: the player and everyone already in the match. */
		exclude?: string[];
		/** The name search. Tests pass a stand-in. */
		search?: SearchFn;
		/** Turn the typed text into a chip. */
		oncommit: () => void;
		/** A player was picked from the search results. */
		onpick?: (hit: PlayerHit) => void;
		onremove: () => void;
	} = $props();

	let input = $state<HTMLInputElement | null>(null);
	const a11y = $derived(fieldA11y({ id, error, hint: code !== null && notFound }));
	let list = $state<HTMLElement | null>(null);

	// Bits UI's Combobox owns the list: the arrow keys, the highlighted option, Enter and Escape,
	// and the ARIA wiring. Focus stays in the box while the list is open.
	// svelte-ignore state_referenced_locally
	const finder = new PlayerSearch({
		search,
		// A code, whole or part, is not a name.
		skip: looksLikeCode
	});
	onDestroy(() => finder.clear());

	/** Whether the player wants the list: there is enough text, and Escape has not closed it. */
	let wanted = $state(false);
	/** The box has focus. */
	let here = $state(false);
	/** The invite opened while the player was in the box. It stays when they leave it. */
	let opened = $state(false);
	/** What the slot last told a screen reader about itself, such as "Added Oren Quill." */
	let said = $state('');
	/** The code whose name or note is already known to the player, so it is not said again. */
	// svelte-ignore state_referenced_locally
	let told = name || (notFound && !error) ? code : null;

	// A typed code's name, or the note, comes after the chip: say it once, wherever focus is.
	$effect(() => {
		if (!code || code === told) return;
		if (name) said = `${code} is ${name}.`;
		else if (notFound && !error) said = NOT_FOUND_NOTE;
		else return;
		told = code;
	});

	/**
	 * The invite for a friend nobody was found for (frontend#899). It is in the page, not in the
	 * floating note, because a press on it, a Tab and the share menu all take the box's focus. An
	 * answer that comes after the player left the box doesn't open it, so nothing moves under a tap.
	 */
	const offer = $derived(invite && !code && finder.nameNotFound && (here || opened));
	let offerBox = $state<HTMLElement | null>(null);

	// Before the page changes, so the button still has the focus it is about to lose.
	$effect.pre(() => {
		const open = offer;
		untrack(() => {
			if (open === opened) return;
			opened = open;
			// A search that was still out found somebody, or failed, after the player left the box.
			if (open || here || code) return;
			if (offerBox?.contains(document.activeElement)) input?.focus();
			else oncommit();
		});
	});

	const hits = $derived(finder.items.filter((hit) => !exclude.includes(hit.code)));
	const showList = $derived(wanted && hits.length > 0 && finder.status !== 'empty');
	const note = $derived.by(() => {
		if (!wanted || showList || offer) return '';
		if (finder.status === 'loading') return 'Searching…';
		if (finder.status === 'results') {
			// The backend found them, but each one is already in this match (or is the player).
			return finder.items.length === 1
				? 'That player is already in this match.'
				: 'Those players are already in this match.';
		}
		return finder.message;
	});
	/** What a screen reader hears when the results change. */
	const announcement = $derived.by(() => {
		if (code) return said;
		if (!wanted) return '';
		if (showList) {
			const count = hits.length;
			// The first name makes the text differ when a new search returns the same count.
			return `${count} ${count === 1 ? 'player' : 'players'} found, starting with ${hits[0].name}. Use the up and down arrow keys to choose, then Enter.`;
		}
		if (finder.status === 'loading') return '';
		return offer ? `${finder.message} ${INVITE_HELP.record}` : note;
	});

	// Search as the player types. Once there is a chip, the text is empty and the search ends.
	// Only the text drives this: the search reads its own results, which must not re-run it.
	$effect(() => {
		const typed = text;
		untrack(() => finder.query(typed));
		wanted = typed.trim().length >= MIN_SEARCH_LENGTH;
	});

	// On a phone the bottom bar and the keyboard cover the page. The list always opens below the
	// box, so bring it into view once it is placed. The scroll padding (layout.css) clears the bar.
	$effect(() => {
		if (!showList || !list) return;
		const node = list;
		const frame = requestAnimationFrame(() =>
			requestAnimationFrame(() => node.scrollIntoView({ block: 'nearest' }))
		);
		return () => cancelAnimationFrame(frame);
	});

	// The same for the invite, which the tab bar can cover as it opens. With large text both may not
	// fit, so the box goes last: it stays on the screen while the player types.
	$effect(() => {
		if (!offerBox) return;
		offerBox.scrollIntoView({ block: 'nearest' });
		untrack(() => input)?.scrollIntoView({ block: 'nearest' });
	});

	/** Focus what the slot shows now: the chip's remove button, or the box. Both use `id`. */
	async function refocus(added: boolean) {
		await tick();
		// A code entered again has its answer at once, and that has been said.
		if (added && code && code !== told) said = `Added ${code}.`;
		document.getElementById(id)?.focus();
	}

	function pick(value: string | undefined) {
		const hit = hits.find((h) => h.code === value);
		if (!hit) return;
		wanted = false;
		finder.clear();
		onpick?.(hit);
		// Refused when the player is already in the match: there is no chip then.
		if (code === hit.code) {
			told = code;
			said = `Added ${name || code}.`;
		}
		void refocus(true);
	}

	function onkeydown(event: KeyboardEvent) {
		// With the list open, Bits UI handles Enter: it picks the highlighted player. With it
		// closed, Enter would submit the whole form, so it checks the typed code instead.
		if (event.key !== 'Enter' || event.isComposing || showList) return;
		event.preventDefault();
		oncommit();
		void refocus(true);
	}

	function onfocus() {
		here = true;
		wanted = text.trim().length >= MIN_SEARCH_LENGTH;
	}

	function onblur() {
		wanted = false;
		here = false;
		// The invite says what to do, and an error would move it from under a press on it. It can
		// still show for the text before, so a code is checked all the same.
		if (!offer || parsePlayerCode(text).ok) oncommit();
	}

	async function remove() {
		onremove();
		said = '';
		told = null;
		await tick();
		input?.focus();
	}
</script>

<div class="grid gap-1.5">
	{#if code}
		<div class="flex min-w-0">
			<span
				class={[
					'inline-flex min-h-11 max-w-full min-w-0 flex-wrap items-center gap-x-2 rounded-3xl border bg-surface py-1 pl-4 text-secondary @max-3xs:pl-2',
					locked || fixed ? 'pr-4 @max-3xs:pr-2' : 'pr-0',
					error ? 'border-danger' : locked || fixed ? 'border-line' : 'border-secondary'
				]}
			>
				{#if locked}
					<span class="text-sm font-semibold text-muted">You</span>
				{/if}
				{#if name}
					<!-- The name leads, as in the option it was picked from. A long one wraps, the code does not. -->
					<span class="min-w-0 flex-1 basis-16 font-medium break-words" data-testid="chip-name">
						{name}
					</span>
				{/if}
				<span
					class={[
						'open-code shrink-0 whitespace-nowrap',
						name && 'text-sm text-muted',
						error && 'text-danger'
					]}
					data-testid="chip"
				>
					{code}
				</span>
				{#if !locked && !fixed}
					<button
						type="button"
						{id}
						onclick={remove}
						aria-label="Remove {name || code}"
						aria-describedby={a11y.attrs['aria-describedby']}
						class="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-secondary"
					>
						<XIcon aria-hidden="true" class="size-4" />
					</button>
				{/if}
			</span>
		</div>
	{:else}
		<Combobox.Root
			type="single"
			bind:open={() => showList, (value) => (wanted = value)}
			inputValue={text}
			onValueChange={pick}
		>
			<Combobox.Input
				{id}
				bind:ref={input}
				oninput={(event: Event) => (text = (event.currentTarget as HTMLInputElement).value)}
				{onkeydown}
				{onblur}
				{onfocus}
				aria-label={label}
				{...a11y.attrs}
				type="text"
				autocomplete="off"
				autocapitalize="none"
				autocorrect="off"
				spellcheck={false}
				maxlength={CODE_INPUT_MAX_LENGTH}
				{placeholder}
			>
				{#snippet child({ props })}
					<div class="relative">
						<Input {...props} class="open-code" />
						{#if note}
							<p
								class="absolute inset-x-0 top-full z-20 mt-1.5 rounded-2xl border border-field bg-surface px-5 py-3 text-sm text-muted shadow-lg"
								data-testid="search-note"
							>
								{note}
							</p>
						{/if}
					</div>
				{/snippet}
			</Combobox.Input>
			<Combobox.Content bind:ref={list} aria-label="Matching players" avoidCollisions={false}>
				{#each hits as hit (hit.code)}
					<Combobox.Item
						value={hit.code}
						label={hit.name}
						class="flex-wrap justify-between gap-x-4"
					>
						<span class="font-medium">{hit.name}</span>
						<span class="open-code text-sm text-muted">{hit.code}</span>
					</Combobox.Item>
				{/each}
			</Combobox.Content>
		</Combobox.Root>
	{/if}
	<!-- Outside the branches above, so it is still there to say "Added …" once the chip shows. -->
	<div class="sr-only" role="status" aria-live="polite" data-testid="search-status">
		{announcement}
	</div>
	{#if error}
		<FieldError id={a11y.errorId}>{error}</FieldError>
	{:else if code && notFound}
		<FieldDescription id={a11y.hintId} class="max-w-md text-base text-muted">
			{NOT_FOUND_NOTE}
		</FieldDescription>
	{/if}
	{#if offer}
		<div bind:this={offerBox} class="mt-1 grid gap-2">
			<p class="max-w-md text-sm text-muted">{finder.message}</p>
			<p class="max-w-md text-sm text-muted">{INVITE_HELP.record}</p>
			<div class="mt-1"><InviteFriend /></div>
		</div>
	{/if}
</div>
