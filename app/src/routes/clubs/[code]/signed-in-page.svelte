<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { ClubPage } from '#lib/features/clubs/index.js';
	import { simpleView } from '#lib/features/simple-view/index.js';
	import { addressPick } from '../../players/[code]/insights/address-pick.svelte.js';

	/** A club's page, for a signed-in player. `+page.svelte` shows it, a new one for another club. */
	let { code, format }: { code: string; format: string | null } = $props();

	// Singles or Doubles for the rankings, kept in the address like the Insights pages.
	const pick = addressPick(
		() => resolve(ROUTES.club, { code }),
		() => format
	);
</script>

<ClubPage {code} {pick} homeLink={!simpleView.active} />
