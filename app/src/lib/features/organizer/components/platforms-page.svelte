<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		MFA_REQUIRED,
		toAppError,
		type AppError
	} from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		ReauthCancelled,
		failedOnHold,
		session,
		type OrganizerMembership
	} from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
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
		PLATFORMS_LOAD_FAILED,
		PLATFORMS_TITLE,
		PLATFORMS_TRY_AGAIN,
		PLATFORMS_TWO_FACTOR_LINK,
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
		type OrganizerPlatform
	} from '../services.js';
	import { formatDay } from '../verification-format.js';
	import RemovePlatformDialog from './remove-platform-dialog.svelte';

	/**
	 * The Platforms page, `/organizer/platforms/{code}`: which platforms may act for the organizer, and
	 * for an admin a way to grant one access and to remove it. The route mounts a new one for another
	 * organizer or account. Display only: the backend decides who may see, grant or remove.
	 */
	let { code }: { code: string } = $props();

	const FIELD_ID = 'platform-client-id';

	const looseCode = (value: string) => value.toUpperCase().replaceAll('-', '');
	// A failed read of the memberships leaves none. That is not the member leaving, so the page
	// keeps the one it had.
	let lastKnown: OrganizerMembership | null = null;
	const membership = $derived.by(() => {
		const found = session.organizers?.find((m) => looseCode(m.organizer) === looseCode(code));
		if (found) lastKnown = found;
		return found ?? (session.organizersFailed ? lastKnown : null);
	});
	const name = $derived(membership?.name ?? code);
	const admin = $derived(membership?.role === 'admin');

	/** Null until the list is read. */
	let rows = $state<OrganizerPlatform[] | null>(null);
	let loadFailure = $state<Pick<AppError, 'kind' | 'code'> | null>(null);
	/** The account has no two-factor, so the page asks for it in place of everything else. */
	let needsTwoFactor = $state(false);

	let clientId = $state('');
	let fieldError = $state('');
	let grantProblem = $state('');
	let granting = $state(false);

	/** What the last grant or removal did. `count` makes each one a new message. */
	let done = $state<{ count: number; title: string; text: string | null } | null>(null);

	/** The row the confirm is for. It stays set while the dialog closes. */
	let asked = $state<OrganizerPlatform | null>(null);
	let askedOwned = $state(false);
	let removeOpen = $state(false);
	/** What opened the confirm. Not every browser focuses a pressed button, so it is kept here. */
	let opener: HTMLElement | null = null;
	/** Where focus goes when the confirm closes, if not back to its button. */
	let afterRemoval: (() => HTMLElement | null) | null = null;

	let content = $state<HTMLDivElement | null>(null);
	let notice = $state<HTMLDivElement | null>(null);
	let problemBox = $state<HTMLDivElement | null>(null);

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/** Counts the reads, so an older one never overwrites a newer read, grant or removal. */
	let reads = 0;
	let reading = false;

	async function load() {
		const mine = ++reads;
		const current = () => !destroyed && mine === reads;
		reading = true;
		loadFailure = null;
		try {
			const found = await listOrganizerPlatforms(code);
			if (current()) rows = found;
		} catch (cause) {
			if (!current() || cause instanceof AccountChanged) return;
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) askForTwoFactor();
			else loadFailure = { kind: error.kind, code: error.code };
		} finally {
			if (mine === reads) reading = false;
		}
	}

	function setRows(next: OrganizerPlatform[]) {
		rows = next;
		// A read that is out started before this change, so its answer may be older.
		if (reading) void load();
	}

	/** A whole list, just read, so an earlier failure to read it is over. */
	function showFresh(next: OrganizerPlatform[]) {
		loadFailure = null;
		setRows(next);
	}

	function askForTwoFactor() {
		reads++;
		reading = false;
		rows = null;
		loadFailure = null;
		needsTwoFactor = true;
	}

	// An account known to have no two-factor gets the prompt and no read, since the backend would
	// answer 403 `mfa_required`.
	const view = $derived(
		membership === null ? null : session.mfaEnrolled === false ? 'two-factor' : 'list'
	);
	$effect(() => {
		const next = view;
		untrack(() => {
			if (next === null) return;
			if (next === 'two-factor') return askForTwoFactor();
			needsTwoFactor = false;
			void load();
		});
	});

	async function loadAgain() {
		void load();
		// The button is gone. The content stays, whatever it shows next, so focus stays with it.
		await tick();
		content?.focus();
	}

	async function say(title: string, text: string | null) {
		done = { count: (done?.count ?? 0) + 1, title, text };
		await tick();
		notice?.focus();
	}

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
		done = null;
		if (application === '') return refuseField(ENTER_CLIENT_ID);
		if ([...application].length > CLIENT_ID_MAX) return refuseField(CLIENT_ID_TOO_LONG);
		granting = true;
		try {
			const row = await grantPlatform(code, application);
			if (destroyed) return;
			clientId = '';
			setRows(withGrant(row));
			await say(grantedNotice(row.name, name), GRANTED_CHECK);
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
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
		const others = (rows ?? []).filter(
			(other) => other.relation !== 'grant' || other.application !== row.application
		);
		const at = others.findIndex(
			(other) => other.relation === 'grant' && other.application > row.application
		);
		return at === -1 ? [...others, row] : [...others.slice(0, at), row, ...others.slice(at)];
	}

	async function grantRefused(error: AppError) {
		if (error.code === MFA_REQUIRED) {
			askForTwoFactor();
			await tick();
			content?.focus();
			return;
		}
		if (error.status === 422) return refuseField(CLIENT_ID_REFUSED);
		if (error.code === 'already_granted') {
			void load();
			return refuseField(alreadyListed(name));
		}
		grantProblem = platformsProblem(error, grantNotAllowed(name));
		await tick();
		problemBox?.focus();
	}

	const isOwned = (application: string) =>
		rows?.some((row) => row.relation === 'owner' && row.application === application) ?? false;

	function ask(row: OrganizerPlatform, button: HTMLElement) {
		if (granting) return;
		asked = row;
		askedOwned = isOwned(row.application);
		opener = button;
		afterRemoval = null;
		removeOpen = true;
	}

	function removed(row: OrganizerPlatform) {
		setRows(
			(rows ?? []).filter(
				(other) => other.relation !== 'grant' || other.application !== row.application
			)
		);
		// What the last grant met may not be true any more, such as "already listed".
		fieldError = '';
		grantProblem = '';
		const text = askedOwned ? removedNoticeOwned : removedNotice;
		done = { count: (done?.count ?? 0) + 1, title: text(row.name, name), text: null };
		afterRemoval = () => notice;
	}

	function mfaRequired() {
		askForTwoFactor();
		afterRemoval = () => content;
	}

	function closed() {
		const back = afterRemoval ? afterRemoval() : opener?.isConnected ? opener : content;
		back?.focus();
	}
</script>

<svelte:head>
	<title>{PLATFORMS_TITLE} · OPEN Pickleball</title>
</svelte:head>

<Trail items={[{ label: 'Events', href: resolve(ROUTES.organizer) }, { label: PLATFORMS_TITLE }]} />

<div class="pt-4">
	<h1 class="page-title">{PLATFORMS_TITLE}</h1>
	<p class="mt-1 text-base wrap-anywhere text-muted">{name}</p>
</div>

<div bind:this={content} tabindex="-1" class="flow-root outline-none">
	{#if membership === null}
		<LoadingState label={PLATFORMS_LOADING} variant="page" />
	{:else if needsTwoFactor}
		<Alert class="mt-8 max-w-md">
			<ShieldAlertIcon aria-hidden="true" />
			<AlertTitle>{PLATFORMS_TWO_FACTOR_TITLE}</AlertTitle>
			<AlertDescription>
				{PLATFORMS_TWO_FACTOR_TEXT}
				<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
					{PLATFORMS_TWO_FACTOR_LINK}
				</Button>
			</AlertDescription>
		</Alert>
	{:else}
		{#key done?.count}
			{#if done}
				<!-- Focus scrolls here, so leave room for the sticky top bar. -->
				<div
					bind:this={notice}
					tabindex="-1"
					class="my-8 max-w-md scroll-mt-(--header-height) outline-none"
				>
					<Alert variant="success" class="wrap-anywhere">
						<CircleCheckIcon aria-hidden="true" />
						<AlertTitle>{done.title}</AlertTitle>
						{#if done.text}<AlertDescription>{done.text}</AlertDescription>{/if}
					</Alert>
				</div>
			{/if}
		{/key}

		{#if loadFailure}
			<Alert variant="destructive" class="mt-8 max-w-md wrap-anywhere">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{#if failedOnHold(loadFailure.kind, loadFailure.code)}
						{AGREEMENTS_REQUIRED_MESSAGE}
					{:else if loadFailure.kind === 'not_found'}
						{platformsNotShown(name)}
					{:else}
						{PLATFORMS_LOAD_FAILED}
					{/if}
				</AlertTitle>
			</Alert>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => void loadAgain()}>
				{PLATFORMS_TRY_AGAIN}
			</Button>
		{/if}

		{#if rows === null}
			{#if !loadFailure}
				<LoadingState label={PLATFORMS_LOADING} variant="page" />
			{/if}
		{:else}
			{#if rows.length === 0}
				<div class="mt-8 grid max-w-md gap-2 wrap-anywhere">
					<p>{platformsEmpty(name)}</p>
					<p class="text-muted">{platformsEmptyHint(name)}</p>
				</div>
			{:else}
				<p class="mt-4 max-w-md wrap-anywhere text-muted">{platformsIntro(name)}</p>
				<ItemGroup class="mt-8" aria-label={PLATFORMS_TITLE}>
					<!-- One that is owned and granted is listed twice, once for each. -->
					{#each rows as row (`${row.relation} ${row.application}`)}
						{@const status = Object.hasOwn(PLATFORM_STATUS, row.status)
							? PLATFORM_STATUS[row.status]
							: null}
						<li data-testid="platform">
							<Item>
								<ItemContent class="gap-4 wrap-anywhere">
									<div class="grid gap-2">
										<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
											<ItemTitle>{row.name}</ItemTitle>
											{#if status}<Badge variant={status.variant}>{status.label}</Badge>{/if}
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
	onrows={showFresh}
	onmfarequired={mfaRequired}
	onclosed={closed}
/>
