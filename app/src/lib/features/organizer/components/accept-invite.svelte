<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import type { OrganizerMembership } from '#lib/features/auth/index.js';
	import {
		ACCEPT_MEANS,
		ACCEPT_TITLE,
		ALREADY_MEMBER,
		INVITE_REFUSED,
		notYet,
		organizerStage,
		youNeedTwoFactor,
		yourRoleChanged
	} from '../members-copy.js';
	import { acceptInvite, readMemberships } from '../services.js';
	import InviteCard from './invite-card.svelte';

	/** An invite to act for an organizer. `InviteCard` has the rules. */
	let { inviteKey }: { inviteKey: string } = $props();
</script>

<InviteCard
	path={resolve(ROUTES.organizerInvite, { key: inviteKey })}
	title={ACCEPT_TITLE}
	means={ACCEPT_MEANS}
	refusedText={INVITE_REFUSED}
	alreadyCode="already_member"
	alreadyTitle={ALREADY_MEMBER}
	readKnown={async () => (await readMemberships()).map((m) => m.organizer)}
	accept={(known, options) => acceptInvite(inviteKey, known, options)}
	doneTitle={(joined) => yourRoleChanged(joined.name, joined.role)}
	needsTwoFactor={(joined) => youNeedTwoFactor(joined.name)}
>
	{#snippet doneText(joined: OrganizerMembership)}
		{#each notYet(joined.name, organizerStage(joined)) as line (line)}
			<p>{line}</p>
		{/each}
	{/snippet}
</InviteCard>
