<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		MFA_REQUIRED,
		toAppError,
		type AppError
	} from '#lib/api/index.js';
	import { ReauthCancelled, failedOnHold, session } from '#lib/features/auth/index.js';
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
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		CLIENT_ID,
		CLIENT_ID_HINT,
		CLIENT_ID_MAX,
		CLIENT_ID_REFUSED,
		CLIENT_ID_TOO_LONG,
		ENTER_CLIENT_ID,
		GRANTED_CHECK,
		GRANT_SUBMIT,
		GRANT_TITLE,
		PLATFORMS_LOADING,
		platformsLoadFailed,
		PLATFORMS_TITLE,
		PLATFORMS_TRY_AGAIN,
		PLATFORMS_TWO_FACTOR_TEXT,
		PLATFORMS_TWO_FACTOR_TITLE,
		PLATFORM_STATUS,
		REMOVE_ACCESS,
		alreadyListed,
		grantByAdmin,
		grantMeans,
		grantNeedsVerification,
		grantNotAllowed,
		grantedNotice,
		grantedOn,
		ownedBy,
		platformsEmpty,
		platformsEmptyHint,
		platformsIntro,
		platformsNotShown,
		platformsProblem,
		removedNotice,
		removedNoticeOwned
	} from '../platforms-copy.js';
	import {
		AccountChanged,
		grantPlatform,
		listOrganizerPlatforms,
		membershipFor,
		type OrganizerPlatform
	} from '../services.js';
	import { formatDay } from '../verification-format.js';
	import DoneNotice from './done-notice.svelte';
	import RemovePlatformDialog from './remove-platform-dialog.svelte';
	import TwoFactorNeeded from './two-factor-needed.svelte';

	/**
	 * The Platforms page, `/organizer/platforms/{code}`: which platforms may act for the organizer, and
	 * for an admin a way to grant one access and to remove it. The route mounts a new one for another
	 * organizer or account. Display only: the backend decides who may see, grant or remove.
	 */
	let { code }: { code: string } = $props();

	const FIELD_ID = 'platform-client-id';

	const membership = $derived(membershipFor(code));
	const name = $derived(membership?.name ?? code);
	const admin = $derived(membership?.role === 'admin');

	// An account known to have no two-factor gets the prompt and no read, since the backend would
	// answer 403 `mfa_required`.
	const view = $derived(
		membership === null ? null : session.mfaEnrolled === false ? 'two-factor' : 'list'
	);
	const page = new ListPage<OrganizerPlatform>({
		read: () => listOrganizerPlatforms(code),
		view: () => view
	});

	let clientId = $state('');
	let fieldError = $state('');
	let grantProblem = $state('');
	let granting = $state(false);

	/** The row the confirm is for. It stays set while the dialog closes. */
	let asked = $state<OrganizerPlatform | null>(null);
	let askedOwned = $state(false);
	let removeOpen = $state(false);

	let problemBox = $state<HTMLDivElement | null>(null);

	async function refuseField(message: string) {
		fieldError = message;
		await tick();
		document.getElementById(FIELD_ID)?.focus();
	}

	async function grant(event: SubmitEvent) {
		event.preventDefault();
		if (granting) return;
		const application = clientId.trim();
		fieldError = '';
		grantProblem = '';
		page.done = null;
		if (application === '') return refuseField(ENTER_CLIENT_ID);
		if ([...application].length > CLIENT_ID_MAX) return refuseField(CLIENT_ID_TOO_LONG);
		granting = true;
		try {
			const row = await grantPlatform(code, application);
			if (page.destroyed) return;
			clientId = '';
			page.setRows(withGrant(row));
			await page.say(grantedNotice(row.name, name), GRANTED_CHECK);
		} catch (cause) {
			if (page.destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled)
				return;
			await grantRefused(toAppError(cause));
		} finally {
			granting = false;
		}
	}

	/**
	 * The list with a new grant, where the backend lists it: by client ID, after the owned ones. A
	 * read that answered first can have brought the same grant already.
	 */
	function withGrant(row: OrganizerPlatform): OrganizerPlatform[] {
		const others = (page.rows ?? []).filter(
			(other) => other.relation !== 'grant' || other.application !== row.application
		);
		const at = others.findIndex(
			(other) => other.relation === 'grant' && other.application > row.application
		);
		return at === -1 ? [...others, row] : [...others.slice(0, at), row, ...others.slice(at)];
	}

	async function grantRefused(error: AppError) {
		if (error.code === MFA_REQUIRED) {
			await page.refuseForTwoFactor();
			return;
		}
		if (error.status === 422) return refuseField(CLIENT_ID_REFUSED);
		if (error.code === 'already_granted') {
			void page.load();
			return refuseField(alreadyListed(name));
		}
		grantProblem = platformsProblem(error, grantNotAllowed(name));
		await tick();
		problemBox?.focus();
	}

	const isOwned = (application: string) =>
		page.rows?.some((row) => row.relation === 'owner' && row.application === application) ?? false;

	function ask(row: OrganizerPlatform, button: HTMLElement) {
		if (granting) return;
		asked = row;
		askedOwned = isOwned(row.application);
		page.opened(button);
		removeOpen = true;
	}

	function removed(row: OrganizerPlatform) {
		page.setRows(
			(page.rows ?? []).filter(
				(other) => other.relation !== 'grant' || other.application !== row.application
			)
		);
		// What the last grant met may not be true any more, such as "already listed".
		fieldError = '';
		grantProblem = '';
		const text = askedOwned ? removedNoticeOwned : removedNotice;
		page.announce(text(row.name, name));
		page.focusNoticeAfter();
	}
</script>

<svelte:head>
	<title>{PLATFORMS_TITLE} · OPEN Pickleball</title>
</svelte:head>

<Trail items={organizerTrail({ label: PLATFORMS_TITLE })} />

<div class="pt-4">
	<h1 class="page-title">{PLATFORMS_TITLE}</h1>
	<p class="mt-1 text-base wrap-anywhere text-muted">{name}</p>
</div>

<div bind:this={page.content} tabindex="-1" class="flow-root outline-none">
	{#if membership === null}
		<LoadingState label={PLATFORMS_LOADING} variant="page" />
	{:else if page.needsTwoFactor}
		<TwoFactorNeeded
			title={PLATFORMS_TWO_FACTOR_TITLE}
			text={PLATFORMS_TWO_FACTOR_TEXT}
			class="mt-8 max-w-md"
		/>
	{:else}
		<DoneNotice done={page.done} bind:ref={page.notice} />

		{#if page.loadFailure}
			<Alert variant="destructive" class="mt-8 max-w-md wrap-anywhere">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{#if failedOnHold(page.loadFailure.kind, page.loadFailure.code)}
						{AGREEMENTS_REQUIRED_MESSAGE}
					{:else if page.loadFailure.kind === 'not_found'}
						{platformsNotShown(name)}
					{:else}
						{platformsLoadFailed(page.loadFailure.kind)}
					{/if}
				</AlertTitle>
			</Alert>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => void page.loadAgain()}>
				{PLATFORMS_TRY_AGAIN}
			</Button>
		{/if}

		{#if page.rows === null}
			{#if !page.loadFailure}
				<LoadingState label={PLATFORMS_LOADING} variant="page" />
			{/if}
		{:else}
			{#if page.rows.length === 0}
				<div class="mt-8 grid max-w-md gap-2 wrap-anywhere">
					<p>{platformsEmpty(name)}</p>
					<p class="text-muted">{platformsEmptyHint(name)}</p>
				</div>
			{:else}
				<p class="mt-4 max-w-md wrap-anywhere text-muted">{platformsIntro(name)}</p>
				<ItemGroup class="mt-8" aria-label={PLATFORMS_TITLE}>
					<!-- One that is owned and granted is listed twice, once for each. -->
					{#each page.rows as row (`${row.relation} ${row.application}`)}
						{const status = $derived(
							Object.hasOwn(PLATFORM_STATUS, row.status) ? PLATFORM_STATUS[row.status] : null
						)}
						<li data-testid="platform">
							<Item>
								<ItemContent class="gap-4 wrap-anywhere">
									<div class="grid gap-2">
										<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
											<ItemTitle>{row.name}</ItemTitle>
											{#if status}
												<!-- With large text a long status wraps in the column (frontend#862). -->
												<Badge
													variant={status.variant}
													class="h-auto min-h-6 max-w-full shrink whitespace-normal wrap-anywhere"
												>
													{status.label}
												</Badge>
											{/if}
										</div>
										{#if status?.why}<p class="max-w-md text-sm">{status.why}</p>{/if}
										<div class="text-sm text-muted">
											{#if row.relation === 'owner'}
												<p>{ownedBy(name)}</p>
											{:else if row.granted_at !== null}
												<p>{grantedOn(formatDay(row.granted_at))}</p>
											{/if}
											<p>{CLIENT_ID}: {row.application}</p>
										</div>
									</div>
									{#if admin && row.relation === 'grant'}
										<Button
											variant="destructive"
											size="sm"
											class="self-start"
											aria-disabled={granting}
											onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
												ask(row, event.currentTarget)}
										>
											<span>{REMOVE_ACCESS}<span class="sr-only">{` for ${row.name}`}</span></span>
										</Button>
									{/if}
								</ItemContent>
							</Item>
						</li>
					{/each}
				</ItemGroup>
			{/if}

			<Section title={GRANT_TITLE} class="wrap-anywhere">
				<div class="grid max-w-md gap-2 text-muted">
					{#if !admin}
						<p>{grantByAdmin(name)}</p>
					{:else if !membership.verified}
						<p>{grantNeedsVerification(name)}</p>
					{:else}
						{#each grantMeans(name, membership.in_trial) as paragraph (paragraph)}
							<p>{paragraph}</p>
						{/each}
					{/if}
				</div>
				{#if grantProblem}
					<!-- Outside the form: the form goes when the organizer is not verified any more. -->
					<Alert
						variant="destructive"
						bind:ref={problemBox}
						tabindex={-1}
						class="mt-4 max-w-md outline-none"
					>
						<CircleAlertIcon aria-hidden="true" />
						<AlertTitle>{grantProblem}</AlertTitle>
					</Alert>
				{/if}
				{#if admin && membership.verified}
					<form method="post" onsubmit={grant} novalidate class="mt-4 grid max-w-md gap-4">
						<TextField
							id={FIELD_ID}
							name="application"
							label={CLIENT_ID}
							autocomplete="off"
							autocapitalize="none"
							spellcheck={false}
							required
							readonly={granting}
							bind:value={clientId}
							error={fieldError}
							hint={CLIENT_ID_HINT}
						/>
						<div>
							<Button type="submit" aria-disabled={granting} aria-busy={granting}>
								{#if granting}<Spinner />{/if}
								{GRANT_SUBMIT}
							</Button>
						</div>
					</form>
				{/if}
			</Section>
		{/if}
	{/if}
</div>

<RemovePlatformDialog
	bind:open={removeOpen}
	organizer={code}
	{name}
	platform={asked}
	owned={askedOwned}
	onremoved={removed}
	onrows={(next) => page.showFresh(next)}
	onmfarequired={() => page.mfaRequired()}
	onclosed={() => page.closed()}
/>
