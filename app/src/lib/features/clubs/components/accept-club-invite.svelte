<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { InviteCard } from '#lib/features/organizer/index.js';
	import {
		ACCEPT_CLUB_MEANS,
		ACCEPT_CLUB_REFUSED,
		ACCEPT_CLUB_TITLE,
		ALREADY_ADMIN,
		GO_TO_CLUB,
		clubNeedsTwoFactor,
		nowClubAdmin
	} from '../copy.js';
	import { acceptClubInvite, readClubs, type ClubProfile } from '../services.js';

	/** An invite to become an admin of a club. `InviteCard` has the rules. */
	let { inviteKey }: { inviteKey: string } = $props();
</script>

<InviteCard
	path={resolve(ROUTES.clubInvite, { key: inviteKey })}
	title={ACCEPT_CLUB_TITLE}
	means={ACCEPT_CLUB_MEANS}
	refusedText={ACCEPT_CLUB_REFUSED}
	alreadyCode="already_admin"
	alreadyTitle={ALREADY_ADMIN}
	readKnown={async () => (await readClubs()).map((c) => c.club)}
	accept={(known, options) => acceptClubInvite(inviteKey, known, options)}
	doneTitle={(club: ClubProfile) => nowClubAdmin(club.name)}
	needsTwoFactor={(club: ClubProfile) => clubNeedsTwoFactor(club.name)}
	next={(club: ClubProfile) => ({
		href: resolve(ROUTES.clubManage, { code: club.club }),
		label: GO_TO_CLUB
	})}
/>
