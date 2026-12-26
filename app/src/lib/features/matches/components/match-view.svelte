<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { resolve } from '$app/paths';
	import { AGREEMENTS_REQUIRED_MESSAGE, isAgreementsRequired, isAppError } from '#lib/api/index.js';
	import {
		ROUTES,
		awaitsTeams,
		needsViewerConfirmation,
		parseMatchCode,
		type Match,
		type MatchCode
	} from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { ReportOrganizer } from '#lib/features/organizer-reports/index.js';
	import { EventRecapLink, myCode } from '#lib/features/players/index.js';
	import { findEarlierReports, ownScores } from '#lib/features/same-teams/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import {
		Empty,
		EmptyContent,
		EmptyDescription,
		EmptyHeader,
		EmptyMedia,
		EmptyTitle
	} from '#lib/ui/empty/index.js';
	import { actionProblem } from '../action-problem.js';
	import { countsNow } from '../action-answer.js';
	import { matchesAddress } from '../list-address.js';
	import { findMatchToSettle } from '../find-to-settle.js';
	import { matchCache, type HoldState, type MatchAction } from '../cache.svelte.js';
	import { formatDayMonth, formatName, formatShortDate, matchTag } from '../format.js';
	import {
		confirmMatch,
		disputeMatch,
		disputeVoid,
		findHold,
		findOrganizerDispute,
		getMatch,
		mayListOrganizerDisputes,
		vouchForMatch,
		withdrawDispute,
		withdrawVoidDispute
	} from '../services.js';
	import {
		BACK_TO_DISPUTES,
		MATCH_NEEDS_TWO_FACTOR,
		NO_LONGER_DISPUTED,
		VOID_NO_LONGER_DISPUTED,
		TWO_FACTOR_LINK
	} from '../settle.js';
	import { DISPUTE_USED, VOID_DISPUTE_USED, canDisputeConfirmed, panelIsQuiet } from '../status.js';
	import CodeGate from './code-gate.svelte';
	import DisputeDialog from './dispute-dialog.svelte';
	import DisputeSection from './dispute-section.svelte';
	import MatchTags from './match-tags.svelte';
	import MatchDetails from './match-details.svelte';
	import MatchRatingChange from './match-rating-change.svelte';
	import Scoreboard from './scoreboard.svelte';
	import SettleSection from './settle-section.svelte';
	import StatusPanel from './status-panel.svelte';
	import VouchDialog from './vouch-dialog.svelte';
	import WithdrawDialog from './withdraw-dialog.svelte';

	/** The match code from the address, as typed. */
	let { code: raw }: { code: string } = $props();

	const parsed = $derived(parseMatchCode(raw));
	const code = $derived(parsed.ok ? parsed.value : null);

	// The back link always goes to Matches, whatever page opened this one. The browser's back
	// button returns to that page.
	// The list lives under the player, so the trail goes there once the player's code is known.
	const matchesHref = $derived(matchesAddress(myCode.code));

	// Reading the match from the API. A cached copy shows meanwhile, and the response replaces it.
	// `missing` is a 404: the API says the same for a match the player was not in and an unknown
	// code. `signed-out` is a 401. The result belongs to one code, so a result for the code the
	// page just left is ignored. `fetched` is the response itself, for when the cache won't keep it.
	// `listed` says whether one of the organizer's two lists has the match (its disputes, or its
	// disputed voids), so the viewer may settle it.
	// Null while that is not known. A read of the same code keeps the last answer until it has one.
	// `ofVoid` says which dispute that is: of the match, or of its void. It is what the match said when
	// it was read, because settling changes the cached match before the page leaves.
	type Result = {
		code: MatchCode | null;
		state: 'loading' | 'done' | 'missing' | 'signed-out' | 'error';
		fetched: Match | null;
		listed: boolean | null;
		ofVoid: boolean;
	};
	let result = $state<Result>({
		code: null,
		state: 'loading',
		fetched: null,
		listed: null,
		ofVoid: false
	});
	// When the read failed: was it the connection, or a problem on our side?
	let offline = $state(false);
	let throttled = $state(false);
	let held = $state(false);
	const mine = $derived(result.code === code);
	const lookup = $derived(mine ? result.state : 'loading');
	// Settle controls show only for a match the backend listed for this viewer to settle.
	// Once the memberships are known and the account may not list disputes (no member, or
	// two-factor off), an unknown answer is "not listed": no read would change it.
	const listed = $derived.by(() => {
		if (!mine) return null;
		if (result.listed !== null) return result.listed;
		return session.organizers !== null && !mayListOrganizerDisputes() ? false : null;
	});
	// A settle of this match got 409 and the match is gone, so the not-found text says why.
	let settledElsewhere = $state<MatchCode | null>(null);
	// Whether that dispute was of a void. The match is gone by then, so it is kept here.
	let goneVoid = $state(false);
	// It belongs to one visit to one match.
	$effect.pre(() => {
		void code;
		untrack(() => {
			if (settledElsewhere !== code) settledElsewhere = null;
		});
	});

	// The cached copy shows at once, when the player came from a list or just recorded the match.
	// A 404 or a 401 hides it, because the API says it is not theirs or not there, or they are out.
	const match = $derived.by(() => {
		if (!code || lookup === 'missing' || lookup === 'signed-out') return undefined;
		const cached = matchCache.get(code);
		const own = mine ? result.fetched : null;
		return cached && own ? withOwnText(cached, own) : (cached ?? own ?? undefined);
	});
	// `MatchOut` has no hold field, so the holds list says whether the match is held. The cache
	// keeps what the home list or this page's own lookup found.
	const hold = $derived(match && code ? matchCache.holdOf(code) : undefined);
	// "Doubles, 14 Nov". The match code is in Details, not in the tab.
	// The page's name: the tab title without the site name, and the trail's last step.
	const pageName = $derived(
		match ? `${formatName(match.format)}, ${formatDayMonth(match.playedOn)}` : 'Match'
	);
	const title = $derived(`${pageName} · OPEN Pickleball`);
	const trail = $derived([
		{ label: 'Home', href: resolve(ROUTES.home) },
		{ label: 'Matches', href: matchesHref },
		{ label: pageName }
	]);

	// Counts reads and actions. A read that finishes after a newer one started, or after the player
	// confirmed or disputed, is ignored, so it can't bring back an older state.
	let run = 0;
	// Work that starts after the page is gone can't tell by `run`, so it asks this.
	let gone = false;
	onDestroy(() => {
		gone = true;
		run++;
	});

	/**
	 * The cached copy, with the text about the rating change from this page's own answer when the copy
	 * has none. A list caches its rows whenever it answers, also after this page's read, and a row has
	 * no text. The text is about its own answer's change, so it stays only while the copy has the same
	 * status and the same change.
	 */
	function withOwnText(cached: Match, own: Match): Match {
		const { ratingExplanation } = own;
		if (cached.ratingExplanation !== undefined || !ratingExplanation) return cached;
		const [a, b] = [cached.ratingChange, own.ratingChange];
		const same =
			cached.status === own.status &&
			(a && b
				? a.delta === b.delta &&
					a.provisional === b.provisional &&
					a.demonstration === b.demonstration
				: a === null && b === null);
		return same ? { ...cached, ratingExplanation } : cached;
	}

	/** Keep a match the API returned, in the cache and on the page. */
	function adopt(found: Match) {
		matchCache.remember(found);
		if (result.code === found.code) result.fetched = found;
	}

	/** The status heading, or the page title when a confirmed match shows no status panel. */
	function statusTarget(): HTMLElement | null {
		return document.getElementById('status-heading') ?? document.getElementById('match-title');
	}

	/** Move focus to the status heading, but only when the page lost it (it was on a control that is gone). */
	function rescueFocus() {
		if (!document.activeElement || document.activeElement === document.body) {
			statusTarget()?.focus();
		}
	}

	/**
	 * Did the API's answer change on whether the player can dispute, or withdraw a dispute, or on
	 * where the dispute of the organizer's void stands?
	 */
	function answersChanged(before: Match, after: Match): boolean {
		return (
			before.canDispute !== after.canDispute ||
			before.canWithdrawDispute !== after.canWithdrawDispute ||
			JSON.stringify(before.voidDispute) !== JSON.stringify(after.voidDispute)
		);
	}

	/** Did the read change what the player sees or can do? */
	function changed(
		before: Match,
		after: Match,
		holdBefore: HoldState | undefined,
		holdAfter: HoldState | undefined
	): boolean {
		return (
			before.status !== after.status ||
			// A hold the page did not know of before is not a change the player saw.
			(holdBefore !== undefined && holdBefore.vouched !== holdAfter?.vouched) ||
			before.viewerDecision !== after.viewerDecision ||
			answersChanged(before, after) ||
			JSON.stringify(before.confirmedBySide) !== JSON.stringify(after.confirmedBySide)
		);
	}

	// True while Try again on the saved-copy line is running, so the line stays and focus stays on it.
	let retrying = $state(false);
	async function retry() {
		if (retrying) return;
		retrying = true;
		try {
			await load();
		} finally {
			retrying = false;
		}
	}

	/**
	 * Read the match and whether it is held, side by side. The holds list also has the event
	 * matches a member of the event's organizer may vouch for, which `GET matches/{code}` gives
	 * players only, so a 404 shows the match from the holds list when it is there. Whether it is
	 * held stays unknown when only the holds list fails. After those, a member of an organizer
	 * reads the organizer's lists: both on a 404, for a match to settle, and the disputes list for a
	 * disputed Event match of its organizer, for whether it may settle it (`listed`). `before` is
	 * what the page knew of that, kept when the disputes read fails. Throws what the match read
	 * threw, or, when only the organizer's lists could have the match, what that read threw.
	 */
	async function read(
		code: MatchCode,
		before: boolean | null = null
	): Promise<{ match: Match; listed: boolean | null }> {
		const [matchRead, holdRead] = await Promise.allSettled([
			getMatch(code, { remember: false }),
			findHold(code)
		]);
		const notFound =
			matchRead.status === 'rejected' &&
			isAppError(matchRead.reason) &&
			matchRead.reason.kind === 'not_found';
		const found =
			matchRead.status === 'fulfilled'
				? matchRead.value
				: notFound && holdRead.status === 'fulfilled' && holdRead.value
					? holdRead.value.match
					: null;
		if (found) return { match: found, listed: await listedToSettle(found, before) };
		// A member who did not play reads a match to settle from the organizer's lists only: its
		// disputes, then its disputed voids.
		// A failed list read is the page's error, with Try again, not "not found".
		if (notFound && mayListOrganizerDisputes()) {
			const fromList = await findMatchToSettle(code);
			// A void is there to settle only while its dispute is open.
			if (fromList && (fromList.status !== 'voided' || fromList.voidDispute?.open)) {
				return { match: fromList, listed: true };
			}
		}
		throw matchRead.status === 'rejected' ? matchRead.reason : new Error('unreachable');
	}

	/**
	 * Whether the organizer disputes list has a match the page read some other way. Asked only for
	 * a disputed Event match of an organizer the viewer is a member of. The viewer's own team is
	 * never checked: the backend leaves out the matches its player plays in. A failed read keeps
	 * what the page knew (`before`), and the next read asks again.
	 */
	async function listedToSettle(found: Match, before: boolean | null): Promise<boolean | null> {
		if (found.status !== 'disputed' || !found.event) return false;
		// Not known yet: the page reads again once the memberships say the account may list them.
		if (session.organizers === null) return null;
		if (!session.isMemberOf(found.event.organizer) || !mayListOrganizerDisputes()) return false;
		try {
			return (await findOrganizerDispute(found.code)) !== null;
		} catch {
			return before;
		}
	}

	async function load() {
		if (!code) return;
		const token = ++run;
		const shown = match;
		const holdShown = hold;
		const before = result.code === code ? result.listed : null;
		const ofVoid = result.code === code && result.ofVoid;
		result = { code, state: 'loading', fetched: null, listed: before, ofVoid };
		try {
			const { match: found, listed: settleable } = await read(code, before);
			if (token !== run) return;
			adopt(found);
			result = {
				code,
				state: 'done',
				fetched: found,
				listed: settleable,
				ofVoid: found.status === 'voided'
			};
			// The match is readable again, so it was not settled away.
			if (settledElsewhere === code) settledElsewhere = null;
			// The saved-copy line goes with the retry, so focus has to move on after this.
			retrying = false;
			if (shown) {
				if (changed(shown, found, holdShown, matchCache.holdOf(code))) {
					toast('This match changed. Here is where it stands.');
				}
				// The control that had focus may be gone now, even when the status did not change.
				await tick();
				// The player may have left, or acted, while the page updated.
				if (token === run) rescueFocus();
			}
		} catch (cause) {
			if (token !== run) return;
			if (isAppError(cause) && cause.kind === 'not_found') {
				matchCache.forget(code);
				result = { code, state: 'missing', fetched: null, listed: false, ofVoid: false };
			} else if (isAppError(cause) && cause.kind === 'unauthenticated') {
				result = { code, state: 'signed-out', fetched: null, listed: null, ofVoid: false };
			} else {
				offline = isAppError(cause) && cause.kind === 'network';
				throttled = isAppError(cause) && cause.kind === 'throttled';
				held = isAgreementsRequired(cause);
				result = { ...result, code, state: 'error' };
			}
		}
	}

	$effect(() => {
		// Rerun when the address or the signed-in player changes.
		void [code, myCode.code];
		if (myCode.status === 'ready' && code) untrack(() => void load());
	});

	// Opened from an address, the page can read the match before the memberships are known. Once
	// the account may list organizer disputes, read again when that read could have found more: a
	// match it could not find, or a disputed Event match it did not list.
	const mayList = $derived(mayListOrganizerDisputes());
	$effect(() => {
		if (!mayList) return;
		untrack(() => {
			if (!code || myCode.status !== 'ready' || result.code !== code) return;
			const shown = result.fetched;
			const unlisted =
				result.state === 'done' && !result.listed && shown?.status === 'disputed' && shown.event;
			if (result.state === 'missing' || unlisted) void load();
		});
	});

	// The record page hands the match over, and this page says once that the player just recorded it.
	// The correction page does the same for a correction.
	let justRecorded = $state(false);
	let justCorrected = $state(false);
	$effect(() => {
		const current = code;
		untrack(() => {
			justRecorded = current ? matchCache.takeRecorded(current) : false;
			justCorrected = current ? matchCache.takeCorrected(current) : false;
		});
	});
	// The correction the player saved in place of this match, in this visit.
	const replacedBy = $derived(code ? matchCache.replacementOf(code) : undefined);

	// Reported as another match of the same teams on that day, while the viewer's team has yet to
	// confirm it. The note links to the matches before it. A failed read leaves out only the links.
	const noted = $derived(match?.anotherMatch === true && needsViewerConfirmation(match));
	let earlier = $state.raw<{ of: MatchCode; matches: Match[] } | null>(null);
	const before = $derived(
		earlier && earlier.of === code
			? earlier.matches.map((one) => ({
					href: resolve('/matches/[code]', { code: one.code }),
					scores: ownScores(one, myCode.code)
				}))
			: []
	);
	$effect(() => {
		// Read once for each match and account, not for every new copy of the match.
		void [code, myCode.code];
		if (!noted) return;
		const shown = untrack(() => match);
		if (!shown) return;
		const of = shown.code;
		let current = true;
		const { playedOn, format } = shown;
		const teamA = shown.teamA.players.map((player) => player.code);
		const teamB = shown.teamB.players.map((player) => player.code);
		findEarlierReports({ teamA, teamB, playedOn, format }).then(
			(found) => {
				const matches = found.filter((one) => one.code !== of && one.createdAt < shown.createdAt);
				if (current) earlier = { of, matches };
			},
			() => {
				// The note says enough without the links.
			}
		);
		return () => {
			current = false;
			earlier = null;
		};
	});

	let busy = $state<MatchAction | null>(null);
	let error = $state<string | null>(null);
	// The action `error` is about, so the reason shows next to that action's button.
	let failed = $state<MatchAction | null>(null);
	// A confirmed match offers Dispute in its own section under Details, not in the status panel.
	const disputable = $derived(match !== undefined && canDisputeConfirmed(match));
	const disputeError = $derived(disputable && failed === 'dispute' ? error : null);
	const panelError = $derived(disputeError === null ? error : null);
	let disputeOpen = $state(false);
	let withdrawOpen = $state(false);
	let vouchOpen = $state(false);
	// The dispute and withdraw dialogs say what the match's status calls for, and their buttons do it.
	const voided = $derived(match?.status === 'voided');
	// The match the open dialog asks about. Its button acts on this one or on nothing.
	let asked: MatchCode | null = null;

	// Settles once the open dialog is gone. While it is open it traps focus, and it hands focus
	// back (the dialog's onCloseAutoFocus) after it unmounts, so the page waits for that, not a timer.
	let dialogGone: Promise<void> = Promise.resolve();
	let dialogDone: () => void = () => {};

	// A reason and an open dialog belong to one match. The route keeps this component when the
	// address changes.
	$effect.pre(() => {
		void code;
		untrack(() => {
			error = null;
			failed = null;
			disputeOpen = withdrawOpen = vouchOpen = false;
			// A dialog that goes with the whole page may never say it closed, so nothing waits for it.
			dialogDone();
		});
	});

	function openDialog(which: 'dispute' | 'withdraw' | 'vouch') {
		asked = code;
		dialogGone = new Promise((done) => (dialogDone = done));
		if (which === 'dispute') disputeOpen = true;
		else if (which === 'withdraw') withdrawOpen = true;
		else vouchOpen = true;
	}

	/** The dialog is gone. When the match changed under it, focus goes to the match now shown. */
	async function dialogClosed() {
		dialogDone();
		if (asked === code) return;
		// After the dialog has handed focus back to the button that opened it.
		await tick();
		statusTarget()?.focus();
	}

	/**
	 * Move focus to an element of the match the player acted on, once the buttons are enabled
	 * again and the open dialog is gone.
	 */
	async function focusAfterDialog(id: string, acted: MatchCode) {
		await tick();
		await dialogGone;
		if (code !== acted) return;
		// The button may be gone after a fresh read, so the status heading takes focus then.
		(document.getElementById(id) ?? statusTarget())?.focus();
	}

	/**
	 * The API said the match can't take this action, so the page is out of date. Read the match
	 * again and show where it stands. Returns false when that did not work. `acted` is the match on
	 * the page when this starts. The player may leave it meanwhile, and then there is no toast. When
	 * the account changed meanwhile, the answer is not the new account's, so nothing is kept or said.
	 */
	async function refresh(acted: MatchCode): Promise<boolean> {
		const sentBy = session.email;
		try {
			// What the page shows now. The fresh read replaces it in the cache.
			const shown = match;
			const heldBefore = hold !== undefined;
			const token = ++run;
			const { match: found, listed: settleable } = await read(acted, listed);
			if (session.email !== sentBy) return false;
			adopt(found);
			if (token === run && result.code === acted) {
				result.listed = settleable;
				result.ofVoid = found.status === 'voided';
			}
			const heldNow = matchCache.holdOf(acted) !== undefined;
			const differs =
				found.status !== shown?.status ||
				heldBefore !== heldNow ||
				(shown !== undefined && answersChanged(shown, found));
			if (code === acted && differs) {
				toast('This match changed. Here is where it stands.');
			}
			return true;
		} catch {
			return false;
		}
	}

	/**
	 * A settle got 409: the match, or its void, is no longer disputed. Read it again. A member who
	 * did not play can't read it once it leaves the organizer's lists, so the not-found text then
	 * says why.
	 */
	async function settleConflict() {
		if (!code) return;
		const current = code;
		const ofVoid = result.ofVoid;
		settledElsewhere = current;
		goneVoid = ofVoid;
		await load();
		await tick();
		if (code !== current) return;
		if (result.state === 'missing') {
			document.getElementById('match-gone-title')?.focus();
		} else {
			toast(ofVoid ? VOID_NO_LONGER_DISPUTED : NO_LONGER_DISPUTED);
			statusTarget()?.focus();
		}
	}

	/**
	 * The answer to an action has no rating change, so read the match once more for it when the
	 * match is confirmed now. Only the change and the text about it are kept, and only while the page
	 * still shows what the action left: not after a newer read or action, on another match, for
	 * another account or once the page is gone. When the read fails the change stays unknown, and the
	 * page leaves its section out.
	 */
	async function readRatingChange(acted: MatchCode, account: string | null) {
		const wanted = () =>
			!gone &&
			code === acted &&
			session.email === account &&
			match?.status === 'confirmed' &&
			match.viewerSide !== null &&
			match.ratingChange === undefined;
		if (!wanted()) return;
		const token = run;
		try {
			const found = await getMatch(acted, { remember: false });
			if (token !== run || !wanted() || !match || found.status !== 'confirmed') return;
			// Both from this one answer, because the text is about its change.
			const { ratingChange, ratingExplanation } = found;
			adopt({ ...match, ratingChange, ratingExplanation });
		} catch {
			// The action went through, so there is nothing to say.
		}
	}

	/**
	 * Send an action for `acted`, the match the player acted on. The player may open another match
	 * while the answer is on its way, so nothing after an `await` here reads the page's match, other
	 * than to ask whether it is still this one.
	 */
	async function act(action: MatchAction, acted: MatchCode | null) {
		if (!acted || acted !== code || busy) return;
		const onVoid = action === 'dispute-void' || action === 'withdraw-void';
		// An answer about a void that lands after the account changed is not the new account's to see.
		const sentBy = session.email;
		const notTheirs = () => onVoid && session.email !== sentBy;
		busy = action;
		error = null;
		// Why the action did nothing, if it did.
		let reason: string | null = null;
		// A first read still out must not overwrite what this action gets.
		run++;
		if (result.code === acted && result.state === 'loading') result.state = 'done';
		// Where focus goes once the buttons are enabled again. A button that is aria-disabled keeps focus, so this does not move it a second time.
		let focusId = 'status-heading';
		try {
			if (action === 'confirm') {
				const updated = await confirmMatch(acted);
				adopt(updated);
				toast(
					countsNow(updated)
						? 'Confirmed. The match now counts.'
						: 'Confirmed. Thanks for checking the score.'
				);
			} else if (action === 'dispute') {
				const updated = await disputeMatch(acted);
				adopt(updated);
				// Only an open dispute of this player's: the match can be disputed by another player
				// only, and a dispute of this player's can be settled already.
				if (updated.canWithdrawDispute) {
					toast('Match disputed');
				} else {
					// Not an error: the backend answers a second dispute with the match as it was.
					reason = DISPUTE_USED;
					focusId = 'dispute-button';
				}
			} else if (action === 'dispute-void') {
				const updated = await disputeVoid(acted);
				if (notTheirs()) return;
				adopt(updated);
				if (updated.voidDispute?.mine === 'open') {
					toast('Void disputed. The match stays voided.');
				} else {
					// Not an error, as above.
					reason = VOID_DISPUTE_USED;
					focusId = 'dispute-void-button';
				}
			} else if (action === 'withdraw-void') {
				const updated = await withdrawVoidDispute(acted);
				if (notTheirs()) return;
				adopt(updated);
				toast(
					updated.voidDispute?.open
						? 'Dispute withdrawn. Another player still disputes this void.'
						: 'Dispute withdrawn. The match stays voided.'
				);
			} else if (action === 'vouch') {
				const updated = await vouchForMatch(acted);
				adopt(updated);
				// The answer doesn't say whether the hold ended, so read the holds list.
				let ended: boolean | null = null;
				try {
					ended = (await findHold(acted)) === null;
				} catch {
					// The vouch went through. The page shows the vouch and checks again next time.
				}
				toast(
					ended === null
						? 'Vouched for this match.'
						: !ended
							? 'Vouched. The hold ends once the others vouch too.'
							: updated.status === 'confirmed' && !awaitsTeams(updated)
								? 'Vouched. The hold has ended and the match now counts.'
								: 'Vouched. The hold has ended.'
				);
			} else {
				const updated = await withdrawDispute(acted);
				adopt(updated);
				toast(
					updated.status === 'disputed'
						? 'Dispute withdrawn. Another player still disputes this match.'
						: countsNow(updated)
							? 'Dispute withdrawn. The match counts again.'
							: 'Dispute withdrawn.'
				);
			}
		} catch (cause) {
			// Whatever the action was: a refusal that lands after the account changed is not the new
			// account's. Reading the match again would also drop that account's own read.
			if (session.email !== sentBy) return;
			const conflict = isAppError(cause) && cause.kind === 'conflict';
			const refreshed = conflict && code === acted && (await refresh(acted));
			// The account may also have changed while that read was out.
			if (session.email !== sentBy) return;
			if (!refreshed) {
				reason = actionProblem(cause, action);
				// The button the player pressed is still here, so put focus back on it.
				focusId = `${action}-button`;
			} else if (action === 'withdraw' || action === 'vouch' || onVoid) {
				// The page now shows where the match stands. Say why the action did nothing.
				reason = actionProblem(cause, action);
			}
		} finally {
			busy = null;
		}
		// After a vouch's read of the holds list, which replaces the cached copy, with null for the
		// change.
		void readRatingChange(acted, sentBy);
		// The reason and the focus are for the match the player acted on, not for another one.
		if (code !== acted) return;
		error = reason;
		failed = action;
		await focusAfterDialog(focusId, acted);
	}
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

{#if match && myCode.code}
	{const you = $derived(myCode.code)}
	<Trail items={trail} />
	{#if lookup === 'error' || retrying}
		<div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-base text-muted">
			<span role="status">Showing a saved copy.</span>
			<Button variant="outline" size="sm" onclick={retry} aria-disabled={retrying || undefined}>
				{retrying ? 'Trying…' : 'Try again'}
			</Button>
		</div>
	{/if}
	<!-- The header is the title and the tags, the same tags as the match's row on Home and Matches.
	     The scoreboard below says who played and the score. -->
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2 pt-4">
		<h1 id="match-title" tabindex="-1" class="page-title outline-none">
			{formatName(match.format)} · {formatShortDate(match.playedOn)}
		</h1>
		<MatchTags tags={[matchTag(match, hold)]} />
	</div>

	<!-- The status panel always comes first, so it is in the same place for every state and viewer.
	     A confirmed match with nothing else to say drops it, and the tags say where it stands. -->
	{#if !panelIsQuiet(match, hold) || justRecorded || justCorrected || panelError}
		<StatusPanel
			{match}
			{hold}
			{busy}
			error={panelError}
			recorded={justRecorded}
			corrected={justCorrected}
			another={noted ? before : undefined}
			correctHref={resolve('/matches/[code]/correct', { code: match.code })}
			{matchesHref}
			replacedByHref={replacedBy ? resolve('/matches/[code]', { code: replacedBy }) : undefined}
			onconfirm={() => act('confirm', code)}
			ondispute={() => openDialog('dispute')}
			onwithdraw={() => openDialog('withdraw')}
			onvouch={() => openDialog('vouch')}
		/>
	{/if}
	<Scoreboard {match} {you} />

	<MatchRatingChange {match} />

	<MatchDetails {match} />

	{#if disputable}
		<DisputeSection {match} {busy} error={disputeError} ondispute={() => openDialog('dispute')} />
	{/if}

	<!-- An Event's organizer settles its disputes and may be the party at fault, so a player can
	     report it to OPEN Moderators. A Club-only match has no organizer. A member who may settle
	     the match is that organizer, so it gets the settle section instead. A member who did not play
	     gets neither on a match with no dispute to settle, such as a held one. -->
	{#if match.event}
		<!-- A member waits for the answer: the report section would offer to report its own
		     organizer for a moment. -->
		{#if listed === true}
			{#key match.code}
				<SettleSection code={match.code} voided={result.ofVoid} onconflict={settleConflict} />
			{/key}
		{:else if match.viewerSide && (listed === false || (session.organizers !== null && !session.isMemberOf(match.event.organizer)))}
			<ReportOrganizer event={match.event} matchCode={match.code} />
		{/if}
	{/if}

	<!-- Last, because it shows only once its own read says that the recap is ready. -->
	{#if match.event && match.viewerSide && match.status === 'confirmed'}
		<EventRecapLink player={you} event={match.event} />
	{/if}

	<DisputeDialog
		bind:open={disputeOpen}
		{match}
		onconfirm={() => act(voided ? 'dispute-void' : 'dispute', asked)}
		onclosed={dialogClosed}
	/>
	<WithdrawDialog
		bind:open={withdrawOpen}
		{match}
		onconfirm={() => act(voided ? 'withdraw-void' : 'withdraw', asked)}
		onclosed={dialogClosed}
	/>
	<VouchDialog
		bind:open={vouchOpen}
		onconfirm={() => act('vouch', asked)}
		onclosed={dialogClosed}
	/>
{:else if code && (lookup === 'loading' || lookup === 'done')}
	<Trail items={trail} />
	<h1 class="page-title">Match</h1>
	<CodeGate>
		<LoadingState label="Loading the match…" variant="page" />
	</CodeGate>
{:else if code && lookup === 'signed-out'}
	<Trail items={trail} />
	<h1 class="page-title">Match</h1>
	<section class="mt-8 grid justify-items-start gap-3">
		<p class="max-w-md text-muted">Sign in to see your matches.</p>
		<!-- Sign-in returns to this match. The code was checked above, so the path is safe. -->
		<Button
			href={`${resolve(ROUTES.login)}?next=${encodeURIComponent(resolve('/matches/[code]', { code }))}`}
		>
			Sign in
		</Button>
	</section>
{:else if code && lookup === 'error'}
	<Trail items={trail} />
	<h1 class="page-title">Match</h1>
	<div class="mt-8">
		<Alert variant={offline ? 'default' : 'destructive'}>
			{#if offline}
				<WifiOffIcon aria-hidden="true" />
			{:else}
				<CircleAlertIcon aria-hidden="true" />
			{/if}
			<AlertTitle>This match didn't load.</AlertTitle>
			<AlertDescription>
				{#if offline}
					It needs a connection. Check it, then try again.
				{:else if held}
					{AGREEMENTS_REQUIRED_MESSAGE}
				{:else if throttled}
					Too many requests in a short time. Wait a minute, then try again.
				{:else}
					Something went wrong on our side. Wait a moment, then try again.
				{/if}
			</AlertDescription>
			<AlertAction>
				<Button variant="outline" size="sm" onclick={load}>Try again</Button>
			</AlertAction>
		</Alert>
	</div>
{:else if code && settledElsewhere === code}
	<Empty class="mt-4">
		<EmptyHeader>
			<EmptyTitle level="h1" id="match-gone-title" tabindex={-1} class="outline-none">
				{goneVoid ? VOID_NO_LONGER_DISPUTED : NO_LONGER_DISPUTED}
			</EmptyTitle>
		</EmptyHeader>
		<EmptyContent>
			<Button href={resolve(ROUTES.organizer)} variant="outline">{BACK_TO_DISPUTES}</Button>
		</EmptyContent>
	</Empty>
{:else}
	<Empty class="mt-4">
		<EmptyHeader>
			<EmptyMedia>
				<span class="mark size-10 text-line" aria-hidden="true"></span>
			</EmptyMedia>
			<EmptyTitle level="h1">We couldn't find this match</EmptyTitle>
			<EmptyDescription>
				<p>
					Only the players in a match can see it. Check the link, or look for the match in your
					history.
				</p>
				{#if session.isOrganizer && session.mfaEnrolled === false}
					<p>{MATCH_NEEDS_TWO_FACTOR}</p>
				{/if}
			</EmptyDescription>
		</EmptyHeader>
		<EmptyContent>
			<Button href={matchesHref} variant="outline">Back to your matches</Button>
			{#if session.isOrganizer && session.mfaEnrolled === false}
				<Button href={resolve(ROUTES.twoFactor)} variant="outline">{TWO_FACTOR_LINK}</Button>
			{/if}
		</EmptyContent>
	</Empty>
{/if}
