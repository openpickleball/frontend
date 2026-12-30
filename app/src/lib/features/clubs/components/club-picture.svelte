<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { watchSameAccount } from '#lib/features/auth/index.js';
	import { TwoFactorNeeded } from '#lib/features/organizer/index.js';
	import { PictureSection } from '#lib/features/players/index.js';
	import { ClubPictureChange } from '../club-picture.svelte.js';
	import { CLUB_TWO_FACTOR_TEXT, CLUB_TWO_FACTOR_TITLE } from '../copy.js';
	import {
		PICTURE_CONFIRM,
		PICTURE_CROP_TITLE,
		PICTURE_HINT,
		PICTURE_TITLE
	} from '../picture-copy.js';
	import type { ClubProfile } from '../services.js';

	/**
	 * The picture on a club's admin page, for an admin with two-factor. While OPEN has the club's page
	 * down it can only be removed. Mount a new one for another club or account.
	 */
	let { club }: { club: ClubProfile } = $props();

	const { stillSameAccount } = watchSameAccount();
	const change = untrack(() => new ClubPictureChange(club.club, { stillSameAccount }));
	onDestroy(() => change.cancel());
</script>

{#snippet twoFactor()}
	<TwoFactorNeeded title={CLUB_TWO_FACTOR_TITLE} text={CLUB_TWO_FACTOR_TEXT} />
{/snippet}

<PictureSection
	title={PICTURE_TITLE}
	name={club.name}
	picture={club.picture ?? null}
	mayUpload={!club.taken_down && !change.blocked}
	busy={change.busy}
	error={change.error}
	onupload={(file) => change.upload(file)}
	onremove={() => change.remove()}
	onclear={() => change.clear()}
	confirm={PICTURE_CONFIRM}
	addId="club-picture-add"
	hint={PICTURE_HINT}
	cropTitle={PICTURE_CROP_TITLE}
	notice={change.needsTwoFactor ? twoFactor : undefined}
/>
