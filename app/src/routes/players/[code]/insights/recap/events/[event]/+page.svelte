<script lang="ts">
	import { untrack } from 'svelte';
	import {
		EVENT_PAGE_NAME,
		EventRecap,
		EventRecapView,
		FormatPick,
		canShareCard,
		myCode,
		pageOwner
	} from '#lib/features/players/index.js';
	import OwnRecapPage from '../../own-recap-page.svelte';
	import type { PageProps } from './$types';

	let { params, data }: PageProps = $props();
	const code = $derived(params.code);
	const event = $derived(params.event);

	// Whose page it is. It never creates a player.
	const owner = pageOwner({ code: () => code, asked: () => data.preview });
	// Singles and doubles are counted together, so the format is only kept for the way back.
	const format = $derived(new FormatPick({ format: data.format }).query);

	const view = new EventRecapView();
	const own = $derived(owner.yours ? owner.viewer : null);
	$effect(() => {
		const [mine, wanted] = [own, event];
		untrack(() => void view.load(mine, wanted));
		return () => view.cancel();
	});
	// The share cards are offered from 18, like the rating's card on Home. The recap shows at any age.
	const sharer = $derived(
		canShareCard(myCode.birthYear, myCode.birthMonth) ? { name: myCode.displayName } : undefined
	);
</script>

<OwnRecapPage {code} {owner} pageName={EVENT_PAGE_NAME} {format}>
	<EventRecap {view} {sharer} />
</OwnRecapPage>
