<script lang="ts">
	import { session } from '#lib/features/auth/index.js';
	import { myCode } from '#lib/features/players/index.js';
	import SimpleMatchVisit from './simple-match-visit.svelte';

	/** The match code from the address, as typed. */
	let { code }: { code: string } = $props();

	// The root layout keeps this page mounted when another account signs in. A check belongs to one
	// account: its match, its step, its correction and its answers start again for the next one.
	const owner = $derived(`${session.email ?? ''} ${myCode.code ?? ''}`);
</script>

<!--
	Simple view's match page (frontend#760): "Is this score right?" for a match the player has to
	check, and the standard page for every other match. `SimpleMatchVisit` is one visit of one
	account.
-->
{#key owner}
	<SimpleMatchVisit {code} />
{/key}
