<script lang="ts">
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		MFA_REQUIRED,
		toAppError,
		type AppError
	} from '#lib/api/index.js';
	import { ROUTES, emailError, normalizeEmail } from '#lib/domain/index.js';
	import {
		ReauthCancelled,
		failedOnHold,
		loadAccountState,
		session
	} from '#lib/features/auth/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { ListPage } from '../list-page.svelte.js';
	import { organizerTrail } from '../trail.js';
	import { Button } from '#lib/ui/button/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { Item, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		EMAIL,
		EMAIL_REFUSED,
		ENTER_EMAIL,
		INVITED_TEXT,
		INVITED_TITLE,
		INVITE_MEANS,
		INVITE_TITLE,
		LEAVE,
		MAKE,
		MEMBERS_LOADING,
		membersLoadFailed,
		MEMBERS_TITLE,
		MEMBERS_TWO_FACTOR_TEXT,
		MEMBERS_TWO_FACTOR_TITLE,
		NO_NAME,
		NO_PLAYER,
		NO_PLAYER_WHY,
		NO_PLAYER_WHY_YOU,
		REMOVE,
		ROLE,
		ROLE_LABEL,
		SEND_INVITE,
		YOU,
		inviteNotAllowed,
		managedByAdmin,
		memberGone,
		membersNotShown,
		membersProblem,
		newMembersWait,
		roleChanged,
		organizerStage,
		rolesMean,
		tooManyInvites,
		youLeft,
		yourRoleChanged
	} from '../members-copy.js';
	import { PLATFORMS_TRY_AGAIN } from '../platforms-copy.js';
	import {
		AccountChanged,
		inviteMember,
		listMembers,
		looseCode,
		membershipFor,
		type MemberRole,
		type OrganizerMember
	} from '../services.js';
	import MemberDialog, {
		memberName,
		type ChangeableMember,
		type MemberChange
	} from './member-dialog.svelte';
	import DoneNotice from './done-notice.svelte';
	import TwoFactorNeeded from './two-factor-needed.svelte';

	/**
	 * The Members page, `/organizer/members/{code}`: for an admin, who may act for the organizer, with
	 * an invite, role changes and removals. The route mounts a new one for another organizer or
	 * account. Display only: the backend decides who may see or change members.
	 */
	let { code }: { code: string } = $props();

	const FIELD_ID = 'invite-email';
	const ROLE_OPTIONS = (['match_manager', 'admin'] as const).map((value) => ({
		value,
		label: ROLE_LABEL[value]
	}));

	const membership = $derived(membershipFor(code));
	const name = $derived(membership?.name ?? code);

	// A match manager gets no read, since the backend would answer 404. Nor does an account known to
	// have no two-factor: that is a 403 `mfa_required`.
	const view = $derived.by(() => {
		if (membership === null) return null;
		if (membership.role !== 'admin') return 'manager';
		return session.mfaEnrolled === false ? 'two-factor' : 'list';
	});
	const page = new ListPage<OrganizerMember>({
		read: () => listMembers(code),
		view: () => view
	});

	let address = $state('');
	let role = $state<MemberRole>('match_manager');
	let fieldError = $state('');
	let inviteProblem = $state('');
	let inviting = $state(false);

	/** What the confirm is for. It stays set while the dialog closes. */
	let asked = $state<MemberChange | null>(null);
	let dialogOpen = $state(false);

	let problemBox = $state<HTMLDivElement | null>(null);

	async function refuseField(message: string) {
		fieldError = message;
		await tick();
		document.getElementById(FIELD_ID)?.focus();
	}

	async function invite(event: SubmitEvent) {
		event.preventDefault();
		if (inviting) return;
		const email = normalizeEmail(address);
		fieldError = '';
		inviteProblem = '';
		page.done = null;
		if (email === '') return refuseField(ENTER_EMAIL);
		const malformed = emailError(email);
		if (malformed) return refuseField(malformed);
		inviting = true;
		try {
			await inviteMember(code, email, role);
			if (page.destroyed) return;
			address = '';
			role = 'match_manager';
			await page.say(INVITED_TITLE, INVITED_TEXT);
		} catch (cause) {
			if (page.destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled)
				return;
			await inviteRefused(toAppError(cause));
		} finally {
			inviting = false;
		}
	}

	async function inviteRefused(error: AppError) {
		if (error.code === MFA_REQUIRED) {
			await page.refuseForTwoFactor();
			return;
		}
		if (error.status === 422) return refuseField(EMAIL_REFUSED);
		inviteProblem =
			error.code === 'open_invites_limit'
				? tooManyInvites(name)
				: membersProblem(error, inviteNotAllowed(name));
		await tick();
		problemBox?.focus();
	}

	function ask(member: ChangeableMember, to: MemberChange['to'], button: HTMLElement) {
		if (inviting) return;
		asked = { member, to };
		page.opened(button);
		dialogOpen = true;
	}

	/** What the last invite met may not be true any more, such as the limit. */
	function changeDone(title: string) {
		fieldError = '';
		inviteProblem = '';
		page.announce(title);
		page.focusNoticeAfter();
	}

	/** Admins first, then by OPEN Code, with no player last: the backend's order. */
	const byRoleAndCode = (a: OrganizerMember, b: OrganizerMember): number => {
		if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
		if (a.player === b.player) return 0;
		if (a.player === null || b.player === null) return a.player === null ? 1 : -1;
		return a.player < b.player ? -1 : 1;
	};

	function changed(member: ChangeableMember, to: MemberRole) {
		if (page.rows && view === 'list') {
			const next = page.rows.map((row) =>
				row.player === member.player ? { ...row, role: to } : row
			);
			page.setRows(next.sort(byRoleAndCode));
		}
		changeDone(member.you ? yourRoleChanged(name, to) : roleChanged(memberName(member), name, to));
	}

	function gone(member: ChangeableMember) {
		page.setRows((page.rows ?? []).filter((row) => row.player !== member.player));
		changeDone(memberGone(memberName(member), name));
	}

	/**
	 * Away first, then the memberships: reading them here would show this page as not found. The page
	 * is gone by then, and with it what it knows.
	 */
	async function left() {
		const text = youLeft(name);
		const others =
			session.organizers?.some((m) => looseCode(m.organizer) !== looseCode(code)) ?? false;
		page.focusContentAfter();
		await goto(resolve(others ? ROUTES.organizer : ROUTES.home), { replaceState: true });
		toast(text);
		await loadAccountState();
	}
</script>

<svelte:head>
	<title>{MEMBERS_TITLE} · OPEN Pickleball</title>
</svelte:head>

<Trail items={organizerTrail({ label: MEMBERS_TITLE })} />

<div class="pt-4">
	<h1 class="page-title">{MEMBERS_TITLE}</h1>
	<p class="mt-1 text-base wrap-anywhere text-muted">{name}</p>
</div>

{#snippet memberRow(member: OrganizerMember)}
	<Item>
		<ItemContent class="gap-4 wrap-anywhere">
			<div class="grid gap-2">
				<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
					<ItemTitle>
						{member.player === null ? NO_PLAYER : (member.display_name ?? NO_NAME)}
					</ItemTitle>
					{#if member.you}<Badge>{YOU}</Badge>{/if}
				</div>
				<div class="text-sm text-muted">
					<p>{ROLE_LABEL[member.role] ?? member.role}</p>
					{#if member.player !== null}<p>{member.player}</p>{/if}
				</div>
				{#if member.player === null}
					<p class="max-w-md text-sm">{member.you ? NO_PLAYER_WHY_YOU : NO_PLAYER_WHY}</p>
				{/if}
			</div>
			{#if member.player !== null}
				{const target = $derived({ ...member, player: member.player })}
				{const to = $derived(member.role === 'admin' ? 'match_manager' : 'admin')}
				<div class="flex flex-wrap gap-3">
					{@render action(MAKE[to], target, to)}
					{@render action(member.you ? LEAVE : REMOVE, target, 'removed')}
				</div>
			{/if}
		</ItemContent>
	</Item>
{/snippet}

{#snippet action(label: string, member: ChangeableMember, to: MemberChange['to'])}
	<Button
		variant={to === 'removed' ? 'destructive' : 'outline'}
		size="sm"
		aria-label={`${label}, ${memberName(member)}`}
		aria-disabled={inviting}
		onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
			ask(member, to, event.currentTarget)}
	>
		{label}
	</Button>
{/snippet}

{#snippet inviteAlert()}
	{#if inviteProblem}
		<Alert
			variant="destructive"
			bind:ref={problemBox}
			tabindex={-1}
			class="mt-4 max-w-md wrap-anywhere outline-none"
		>
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{inviteProblem}</AlertTitle>
		</Alert>
	{/if}
{/snippet}

<div bind:this={page.content} tabindex="-1" class="flow-root outline-none">
	{#if membership === null}
		<LoadingState label={MEMBERS_LOADING} variant="page" />
	{:else if page.needsTwoFactor}
		<TwoFactorNeeded
			title={MEMBERS_TWO_FACTOR_TITLE}
			text={MEMBERS_TWO_FACTOR_TEXT}
			class="mt-8 max-w-md"
		/>
	{:else}
		<DoneNotice done={page.done} bind:ref={page.notice} />

		{#if view === 'manager'}
			<p class="mt-8 max-w-md wrap-anywhere">{managedByAdmin(name)}</p>
			<!-- The refusal can have brought the new role, and the form is gone with it. -->
			{@render inviteAlert()}
		{/if}

		{#if page.loadFailure}
			<Alert variant="destructive" class="mt-8 max-w-md wrap-anywhere">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{#if failedOnHold(page.loadFailure.kind, page.loadFailure.code)}
						{AGREEMENTS_REQUIRED_MESSAGE}
					{:else if page.loadFailure.kind === 'not_found'}
						{membersNotShown(name)}
					{:else}
						{membersLoadFailed(page.loadFailure.kind)}
					{/if}
				</AlertTitle>
			</Alert>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => void page.loadAgain()}>
				{PLATFORMS_TRY_AGAIN}
			</Button>
		{/if}

		{#if view === 'list' && page.rows === null && !page.loadFailure}
			<LoadingState label={MEMBERS_LOADING} variant="page" />
		{:else if view === 'list' && page.rows !== null}
			<div class="mt-4 grid max-w-md gap-2 wrap-anywhere text-muted">
				{#each rolesMean(name, organizerStage(membership)) as paragraph (paragraph)}
					<p>{paragraph}</p>
				{/each}
				{#if membership.verified}<p>{newMembersWait(name, membership.in_trial)}</p>{/if}
			</div>
			<ItemGroup class="mt-8" aria-label={MEMBERS_TITLE}>
				<!-- Members with no player have nothing of their own to tell them apart. -->
				{#each page.rows as member, index (member.player ?? index)}
					<li data-testid="member">{@render memberRow(member)}</li>
				{/each}
			</ItemGroup>

			<Section title={INVITE_TITLE} class="wrap-anywhere">
				<p class="max-w-md text-muted">{INVITE_MEANS}</p>
				{@render inviteAlert()}
				<form method="post" onsubmit={invite} novalidate class="mt-4 grid max-w-md gap-4">
					<TextField
						id={FIELD_ID}
						name="email"
						type="email"
						label={EMAIL}
						autocomplete="off"
						autocapitalize="none"
						spellcheck={false}
						required
						readonly={inviting}
						bind:value={address}
						error={fieldError}
					/>
					<Segmented name="role" label={ROLE} options={ROLE_OPTIONS} bind:value={role} />
					<div>
						<Button type="submit" aria-disabled={inviting} aria-busy={inviting}>
							{#if inviting}<Spinner />{/if}
							{SEND_INVITE}
						</Button>
					</div>
				</form>
			</Section>
		{/if}
	{/if}
</div>

<MemberDialog
	bind:open={dialogOpen}
	organizer={membership?.organizer ?? code}
	{name}
	stage={membership ? organizerStage(membership) : 'unverified'}
	change={asked}
	onchanged={changed}
	ongone={gone}
	onleft={left}
	onrows={(next) => page.showFresh(next)}
	onmfarequired={() => page.mfaRequired()}
	onclosed={() => page.closed()}
/>
