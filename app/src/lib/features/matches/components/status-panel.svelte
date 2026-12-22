<script lang="ts">
	import type { Match } from '#lib/domain/index.js';
	import { Alert, AlertDescription } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { InfoPopover } from '#lib/ui/info-popover/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import type { HoldState, MatchAction } from '../cache.svelte.js';
	import {
		disputeLabel,
		leadsToMatches,
		matchStatusCopy,
		panelTone,
		statusInfo,
		type PanelTone
	} from '../status.js';

	let {
		match,
		hold,
		busy = null,
		error = null,
		recorded = false,
		corrected = false,
		another,
		correctHref,
		replacedByHref,
		matchesHref,
		onconfirm,
		ondispute,
		onwithdraw = () => {},
		onvouch = () => {}
	}: {
		match: Match;
		/** The match's hold, when the holds list says it is held. `MatchOut` can't say so. */
		hold?: HoldState;
		/** The action in flight, so its button waits. */
		busy?: MatchAction | null;
		/** Why the last action failed. */
		error?: string | null;
		/** The player just recorded this match, so the panel says so. */
		recorded?: boolean;
		/** The player just saved this match as a correction of another one, so the panel says so. */
		corrected?: boolean;
		/**
		 * Set while the player's team has yet to confirm a match reported as another one between these
		 * teams on this day (frontend#783): the matches before it, with their scores.
		 */
		another?: { href: string; scores: string }[];
		/** Where "Correct the score" goes: the correction page for this match. */
		correctHref?: string;
		/**
		 * The match that replaced this one, when the player corrected it in this visit. `MatchOut`
		 * doesn't link the two, so the app only knows it then.
		 */
		replacedByHref?: string;
		/**
		 * The player's matches. The panel links there when the organizer settled the dispute of a void
		 * with a new match, since the API doesn't say which one it is.
		 */
		matchesHref?: string;
		onconfirm: () => void;
		/** Opens the dispute dialog, for the match or its void. The dialog's own button disputes. */
		ondispute: () => void;
		/** Opens the withdraw dialog. The dialog's own button withdraws. */
		onwithdraw?: () => void;
		/** Opens the vouch dialog. The dialog's own button vouches. */
		onvouch?: () => void;
	} = $props();

	const panel = $derived(matchStatusCopy(match, hold));
	// Disputed, on hold and vouch are explained in a popover by the title, for players who ask.
	const info = $derived(statusInfo(match, hold));
	const held = $derived(hold !== undefined && match.status !== 'voided');
	// One panel style for every state. Only the edge changes, and it carries the meaning.
	const EDGE: Record<PanelTone, string> = {
		disputed: 'border-l-disputed',
		held: 'border-l-warning',
		action: 'border-l-secondary',
		plain: 'border-l-line'
	};
	const tone = $derived(panelTone(match, hold));
</script>

<!-- With large text on a phone the panel and its buttons (`ui/button`) give up padding, so a
     button's label keeps its room (frontend#862). -->
<div class="@container mt-8">
	<section
		class="@max-3xs:px-3 border border-l-4 border-line bg-surface px-5 py-5 {EDGE[tone]}"
		aria-labelledby="status-heading"
		data-testid="status-panel"
		data-status={match.status}
		data-held={held || undefined}
		data-tone={tone}
	>
		<div class="flex items-center">
			<h2 id="status-heading" tabindex="-1" class="text-lg font-semibold outline-none">
				{panel.title}
			</h2>
			{#if info}
				<InfoPopover label={info.label} terms={info.terms} />
			{/if}
		</div>
		{#if corrected}
			<p class="mt-2 max-w-md text-secondary">
				You just corrected this match, so it has a new code and the old match is voided.
			</p>
		{:else if recorded}
			<p class="mt-2 max-w-md text-secondary">You just recorded this match.</p>
		{/if}
		<p class="mt-2 max-w-md text-muted">{panel.text}</p>
		{#if another}
			<div class="mt-2 grid max-w-md gap-1">
				<p>
					Reported as another match between these teams on this day, not the same one sent twice.
				</p>
				{#each another as earlier (earlier.href)}
					<p>
						<Button variant="link" size="inline" href={earlier.href} class="tabular-nums">
							Earlier match: {earlier.scores}
						</Button>
					</p>
				{/each}
			</div>
		{/if}
		{#if replacedByHref && match.status === 'voided'}
			<p class="mt-2 max-w-md">
				<Button variant="link" size="inline" href={replacedByHref}>See the corrected match</Button>
			</p>
		{/if}
		{#if matchesHref && leadsToMatches(match)}
			<p class="mt-2 max-w-md">
				<Button variant="link" size="inline" href={matchesHref}>Go to your matches</Button>
			</p>
		{/if}
		{#if error}
			<Alert variant="destructive" class="mt-4 max-w-md">
				<AlertDescription>{error}</AlertDescription>
			</Alert>
		{/if}
		{#if panel.actions.length > 0}
			<div class="mt-4 flex flex-wrap gap-3">
				<!-- In the order `matchStatusCopy` gives, so the order has one home. -->
				{#each panel.actions as action (action)}
					{#if action === 'confirm'}
						<Button
							id="confirm-button"
							onclick={() => busy === null && onconfirm()}
							aria-disabled={busy !== null}
							aria-busy={busy === 'confirm'}
						>
							{#if busy === 'confirm'}<Spinner />{/if}
							{busy === 'confirm' ? 'Confirming…' : 'Confirm score'}
						</Button>
					{:else if action === 'correct' && correctHref}
						<!-- A link to the correction page. Never the main button: a match doesn't wait on it. -->
						<Button
							id="correct-button"
							variant="outline"
							href={busy === null ? correctHref : undefined}
							aria-disabled={busy !== null || undefined}
						>
							Correct the score
						</Button>
					{:else if action === 'dispute' || action === 'dispute-void'}
						<Button
							id="{action}-button"
							variant="destructive"
							class="max-w-full whitespace-normal"
							onclick={() => busy === null && ondispute()}
							aria-disabled={busy !== null}
							aria-busy={busy === action}
						>
							{action === 'dispute' ? disputeLabel(match) : 'Dispute this void'}
						</Button>
					{:else if action === 'withdraw' || action === 'withdraw-void'}
						<Button
							id="{action}-button"
							variant="outline"
							onclick={() => busy === null && onwithdraw()}
							aria-disabled={busy !== null}
							aria-busy={busy === action}
						>
							{#if busy === action}<Spinner />{/if}
							{busy === action ? 'Withdrawing…' : 'Withdraw my dispute'}
						</Button>
					{:else if action === 'vouch'}
						<!-- The main button when it is the only one, else after Confirm and Dispute. -->
						<Button
							id="vouch-button"
							variant={panel.actions.length === 1 ? 'default' : 'outline'}
							class="max-w-full whitespace-normal"
							onclick={() => busy === null && onvouch()}
							aria-disabled={busy !== null}
							aria-busy={busy === 'vouch'}
						>
							{#if busy === 'vouch'}<Spinner />{/if}
							{busy === 'vouch' ? 'Vouching…' : 'This match really happened'}
						</Button>
					{/if}
				{/each}
			</div>
		{/if}
	</section>
</div>
