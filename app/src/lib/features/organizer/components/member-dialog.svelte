<script lang="ts" module>
	import { looseCode, type MemberRole, type OrganizerMember } from '../services.js';

	/** A member with a player, the only kind the backend can change. */
	export type ChangeableMember = OrganizerMember & { player: string };
	/** What the confirm is for: a new role, or a removal. */
	export type MemberChange = { member: ChangeableMember; to: MemberRole | 'removed' };

	/** What to call a member: an inactive account has no name to show, so it goes by its code. */
	export const memberName = (member: ChangeableMember): string =>
		member.display_name ?? member.player;
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, toAppError, type AppError } from '#lib/api/index.js';
	import { ReauthCancelled, takeMembership } from '#lib/features/auth/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import {
		AlertDialog,
		AlertDialogAction,
		AlertDialogCancel,
		AlertDialogContent,
		AlertDialogDescription,
		AlertDialogFooter,
		AlertDialogHeader,
		AlertDialogTitle
	} from '#lib/ui/alert-dialog/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		LEAVE,
		MAKE,
		REMOVE,
		adminRefused,
		changeNotAllowed,
		giveUpAdminText,
		lastAdmin,
		leaveText,
		makeAdminText,
		makeManagerText,
		membersProblem,
		removeText,
		yourChangeNotAllowed,
		type OrganizerStage
	} from '../members-copy.js';
	import {
		AccountChanged,
		changeMemberRole,
		listMembers,
		readMemberships,
		removeMember
	} from '../services.js';

	/**
	 * Asks before it changes a member's role or removes them, and stays open until the backend
	 * answers. A 404 can mean that the member is gone or that the account may not change them, so the
	 * list decides. For your own row the memberships decide, as the list is for admins only.
	 * Display only: the backend decides who may change whom.
	 */
	let {
		open = $bindable(false),
		organizer,
		name,
		stage,
		change,
		onchanged,
		ongone,
		onleft,
		onrows,
		onmfarequired,
		onclosed
	}: {
		open?: boolean;
		/** The organizer's code and name. */
		organizer: string;
		name: string;
		/** How far the organizer is with OPEN, which decides what a role can do. */
		stage: OrganizerStage;
		/** It stays set while the dialog closes, so its text stays too. */
		change: MemberChange | null;
		/** The member has the new role. The dialog is closing, as after each of these but `onrows`. */
		onchanged: (member: ChangeableMember, role: MemberRole) => void;
		/** The member is not one any more: removed now, or before this. */
		ongone: (member: ChangeableMember) => void;
		/** You are not a member any more. The memberships have not been read again. */
		onleft: () => void;
		/** The list, read again after a 404. */
		onrows: (rows: OrganizerMember[]) => void;
		/** The account has no two-factor. */
		onmfarequired: () => void;
		/** The dialog closed: put focus back. */
		onclosed: () => void;
	} = $props();

	let busy = $state(false);
	let problem = $state('');
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	// Each time it opens: no earlier failure.
	$effect.pre(() => {
		if (open) problem = '';
	});

	const text = $derived.by(() => {
		if (!change) return null;
		const { member, to } = change;
		const who = memberName(member);
		if (to === 'removed') {
			return member.you ? leaveText(name) : removeText(who, name, member.role === 'admin');
		}
		if (to === 'admin') return makeAdminText(who, name, stage);
		return member.you ? giveUpAdminText(name, stage) : makeManagerText(who, name, stage);
	});
	const action = $derived.by(() => {
		if (!change) return '';
		if (change.to !== 'removed') return MAKE[change.to];
		return change.member.you ? LEAVE : REMOVE;
	});

	const notAllowed = ({ member }: MemberChange) =>
		member.you ? yourChangeNotAllowed(name) : changeNotAllowed(memberName(member), name);

	/** What is true now: the role, or 'removed'. Null when it isn't known, with the reason shown. */
	async function apply(asked: MemberChange): Promise<MemberChange['to'] | null> {
		const { member, to } = asked;
		try {
			if (to === 'removed') await removeMember(organizer, member.player);
			else await changeMemberRole(organizer, member.player, to);
			return to;
		} catch (cause) {
			if (destroyed || toAppError(cause).kind !== 'not_found') throw cause;
		}
		const now = member.you ? await ownRole() : await listedRole(member);
		// A member who still is what they were was not changed, so the 404 was about who may.
		if (now === 'removed' || now === to) return now;
		if (!destroyed) problem = notAllowed(asked);
		return null;
	}

	async function listedRole(member: ChangeableMember): Promise<MemberChange['to']> {
		const rows = await listMembers(organizer);
		if (!destroyed) onrows(rows);
		return rows.find((row) => row.player === member.player)?.role ?? 'removed';
	}

	async function ownRole(): Promise<MemberChange['to']> {
		const own = (await readMemberships()).find(
			(m) => looseCode(m.organizer) === looseCode(organizer)
		);
		// Not a member any more: the page leaves first, so the memberships stay as they are here.
		if (own && !destroyed) takeMembership(own);
		return own?.role ?? 'removed';
	}

	function problemOf(error: AppError, asked: MemberChange): string {
		if (error.code === 'last_admin') return lastAdmin(name);
		if (error.code === 'admin_account_refused') return adminRefused(memberName(asked.member));
		return membersProblem(error, notAllowed(asked));
	}

	async function confirm() {
		const asked = change;
		if (!asked || busy) return;
		busy = true;
		problem = '';
		try {
			const now = await apply(asked);
			if (now === null || destroyed) return;
			open = false;
			if (now !== 'removed') onchanged(asked.member, now);
			else if (asked.member.you) onleft();
			else ongone(asked.member);
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) {
				open = false;
				onmfarequired();
				return;
			}
			problem = problemOf(error, asked);
		} finally {
			busy = false;
		}
	}

	/** No way out while the change is out: its answer belongs to this dialog. */
	function setOpen(next: boolean) {
		if (next || !busy) open = next;
	}

	function holdWhileBusy(blocked: Event) {
		if (busy) blocked.preventDefault();
	}

	function afterClose(event: Event) {
		event.preventDefault();
		onclosed();
	}
</script>

<AlertDialog bind:open={() => open, setOpen}>
	<AlertDialogContent
		class="max-h-svh overflow-y-auto wrap-anywhere"
		onEscapeKeydown={holdWhileBusy}
		onInteractOutside={holdWhileBusy}
		onCloseAutoFocus={afterClose}
	>
		{#if text}
			<AlertDialogHeader>
				<AlertDialogTitle>{text.title}</AlertDialogTitle>
				<AlertDialogDescription class="grid gap-2">
					{#each text.means as line (line)}
						<span>{`${line} `}</span>
					{/each}
				</AlertDialogDescription>
			</AlertDialogHeader>
		{/if}
		{#if problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{problem}</AlertTitle>
			</Alert>
		{/if}
		<AlertDialogFooter>
			<AlertDialogCancel aria-disabled={busy}>Cancel</AlertDialogCancel>
			<AlertDialogAction
				variant={change?.to === 'admin' ? 'default' : 'destructive-solid'}
				aria-disabled={busy}
				aria-busy={busy}
				onclick={confirm}
			>
				{#if busy}<Spinner />{/if}
				{action}
			</AlertDialogAction>
		</AlertDialogFooter>
	</AlertDialogContent>
</AlertDialog>
