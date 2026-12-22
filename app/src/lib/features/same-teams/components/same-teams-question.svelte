<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleQuestionMarkIcon from '@lucide/svelte/icons/circle-question-mark';
	import type { Match, MatchCode } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		ANSWERS_NOTE,
		NO,
		QUESTION,
		STANDING,
		YES,
		alreadyThere,
		ownScores,
		whoPlayed
	} from '../copy.js';

	/**
	 * Asks whether two teams played again, or one match is being reported twice (frontend#783). It
	 * only asks: the page acts on the answer, and nothing is named without a press of Yes.
	 */
	let {
		earlier,
		own,
		busy = false,
		onyes,
		onno,
		ref = $bindable(null),
		children
	}: {
		/** The matches already there, or only the code of one that could not be read. */
		earlier: readonly (Match | MatchCode)[];
		/** The player's own OPEN code. Their team's points and names come first. */
		own: string;
		/** An answer is under way, so neither button does anything. */
		busy?: boolean;
		onyes: () => void;
		onno: () => void;
		/** The box, which takes focus when the page asks. */
		ref?: HTMLDivElement | null;
		/** More about the match being sent, under the title. */
		children?: Snippet;
	} = $props();

	const id = $props.id();
	const known = $derived(earlier.find((item): item is Match => typeof item !== 'string'));
	const href = (code: MatchCode) => resolve('/matches/[code]', { code });
</script>

<!-- Focused by script when it appears. It is not a control. -->
<Alert bind:ref tabindex={-1} data-testid="same-teams">
	<CircleQuestionMarkIcon aria-hidden="true" />
	<AlertTitle id="{id}-title">{QUESTION}</AlertTitle>
	<!-- Under the icon when large text leaves no room for a word beside it. It takes effect only
	     inside a container, which the record form gives it (frontend#844). -->
	<AlertDescription
		class="grid gap-2 @max-3xs:group-has-[>svg]/alert:col-span-full @max-3xs:group-has-[>svg]/alert:col-start-1"
	>
		<div id="{id}-about" class="grid gap-2">
			{@render children?.()}
			{#if known}<p class="text-secondary">{whoPlayed(known, own)}</p>{/if}
		</div>
		<p>{alreadyThere(earlier.length)}</p>
		<ul class="grid gap-1">
			{#each earlier as item (typeof item === 'string' ? item : item.code)}
				<li>
					{#if typeof item === 'string'}
						<Button variant="link" size="inline" href={href(item)}>Match {item}</Button>
					{:else}
						<Button variant="link" size="inline" href={href(item.code)} class="tabular-nums">
							{ownScores(item, own)}
						</Button>
						· {STANDING[item.status]}
					{/if}
				</li>
			{/each}
		</ul>
		<p>{ANSWERS_NOTE}</p>
		<div class="flex flex-wrap gap-3">
			<Button
				size="sm"
				class="min-h-11 max-w-full whitespace-normal"
				aria-disabled={busy || undefined}
				aria-describedby="{id}-title {id}-about"
				onclick={() => !busy && onyes()}
			>
				{#if busy}<Spinner /> Sending…{:else}{YES}{/if}
			</Button>
			<Button
				variant="outline"
				size="sm"
				class="min-h-11 max-w-full whitespace-normal"
				aria-disabled={busy || undefined}
				aria-describedby="{id}-title {id}-about"
				onclick={() => !busy && onno()}
			>
				{NO}
			</Button>
		</div>
	</AlertDescription>
</Alert>
