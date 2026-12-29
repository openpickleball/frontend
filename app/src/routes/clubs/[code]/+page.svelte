<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { CLUB_LOADING } from '#lib/features/clubs/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { leaveOnClubLoss } from '../../leave-on-loss.svelte.js';
	import { sendOn } from '../../send-on.svelte.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	leaveOnClubLoss(() => params.code);

	// The admin page is at `/clubs/{code}/manage` (frontend#993). Until players have a page here, an
	// admin goes on to it, and the load gives anyone else not found. Don't use a redirect in the load:
	// on a Back or Forward to this address, SvelteKit follows it but writes no history entry. The admin
	// page would then show while the address stays `/clubs/{code}`.
	const club = $derived(session.clubFor(params.code)?.club ?? null);
	const manage = $derived(club === null ? null : resolve(ROUTES.clubManage, { code: club }));
	sendOn(() => manage);
</script>

<svelte:head>
	<title>Club · OPEN Pickleball</title>
</svelte:head>

<h1 class="page-title">Club</h1>
<LoadingState label={CLUB_LOADING} variant="page" />
