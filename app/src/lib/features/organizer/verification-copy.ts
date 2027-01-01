/**
 * Every string the verification screens show (#424): `/organizer/verification/[code]`, the
 * notice and Apply button in a row of Your organizers, See request in Events, the form, the request,
 * its checks and a moderator's question. The offer to close the organizer after a withdrawal is in
 * `close-copy.ts`. The limits on requests and checks hold for each organizer and for each account, so
 * an admin can reach one with another organizer: no new text may say that only this organizer's count.
 * `WITHDRAW_NEW_REQUEST` names only the limit for each organizer, and keeps its words on purpose.
 * No copy promises verification or a time frame: a moderator decides.
 */

export const APPLY = 'Apply';
export const SEE_REQUEST = 'See request';
export const notVerifiedYet = (name: string) =>
	`${name} isn't verified yet. You can create Events once OPEN verifies it.`;
export const applyLabel = (name: string) => `Apply for verification for ${name}`;
export const seeRequestLabel = (name: string) => `${SEE_REQUEST} for ${name}`;

export const APPLY_TITLE = 'Apply for verification';
export const REQUEST_TITLE = 'Verification request';
export const ANSWER_TITLE = 'Answer the moderator';
export const LOADING_REQUEST = 'Loading the verification request…';
export const REQUEST_LOAD_ERROR = "We couldn't load this verification request.";
export const NOT_AN_ADMIN =
	'Only an admin of this organizer can apply for verification or read its request.';
export const TRY_AGAIN = 'Try again';

/** What the form says first. It says OPEN checks links to help, and a moderator decides. */
export const applyIntro = (name: string): string[] => [
	`An OPEN moderator reads this form before ${name} can record matches that count. They may ask you a question. OPEN checks your links to help the moderator, and a moderator decides.`,
	'OPEN never asks for a phone number, a street address, an ID document or a payment.'
];
export const ANSWER_INTRO =
	"To answer, send the whole form again with your changes. It's filled in from your request, so check it and confirm the three statements again.";

export const FIND_TITLE = 'Where players find you';
export const WEBSITE_LABEL = 'Website or social page (optional)';
export const WEBSITE_HINT = 'Starts with https://. Give one to show OPEN you run its domain.';
export const LINKS_LABEL = 'Event listing links';
export const LINKS_HINT =
	'Public pages for past or upcoming events, 1 to 5 links. Each starts with https://.';
export const ADD_LINK = 'Add another link';
export const MAX_LINKS = 5;
export const linkLabel = (n: number) => `Event listing link ${n}`;
export const removeLinkLabel = (n: number) => `Remove link ${n}`;

export const EVENTS_TITLE = 'Your events';
export const EVENTS_MONTH_LABEL = 'Events a month';
export const MATCHES_MONTH_LABEL = 'Matches a month';
export const COUNTS_HINT = 'Your best guess. 0 is fine for a new organizer.';
export const EVENTS_MONTH_MAX = 1000;
export const MATCHES_MONTH_MAX = 100000;
export const METHOD_LABEL = "How you'll send results";
export const METHODS = [
	{ value: 'csv', label: 'A CSV results file, uploaded here' },
	{ value: 'platform', label: 'A tournament or league platform' },
	{ value: 'own_integration', label: 'Our own software, through the OPEN API' }
] as const;
export type SubmissionMethod = (typeof METHODS)[number]['value'];
export const PLATFORM_LABEL = 'Platform name';
export const PLATFORM_MAX = 100;

export const CLUBS_TITLE = 'Clubs';
export const clubsText = (name: string) =>
	`The clubs you run events for, by their OPEN Code, up to 20. A moderator can verify you only when at least one of them has allowed ${name} on OPEN. The club gives you its code.`;
export const CLUB_CODE_LABEL = 'Club code';
export const ADD_CLUB = 'Add';
export const REMOVE = 'Remove';
export const removeClubLabel = (name: string) => `Remove ${name}`;
export const MAX_CLUBS = 20;
export const CLUB_NOT_FOUND = "We couldn't find a club with this code.";
export const CLUB_ALREADY_ADDED = 'You already added this club.';
export const CLUB_LIMIT = 'You can name up to 20 clubs.';
export const CLUB_ENTER_CODE = 'Enter a club code.';
export const CLUB_LOOKUP_FAILED = "We couldn't look up this club. Try again.";

export const ELSE_TITLE = 'Anything else';
export const NOTE_LABEL = 'Note for the moderator (optional)';
export const NOTE_MAX = 1000;
export const noteCount = (n: number) => `${n.toLocaleString('en-US')} of 1,000 characters`;

export const CONFIRM_TITLE = 'You confirm that';
export const ATTESTATIONS = [
	{
		field: 'attests_honest_results',
		label: 'Every result you send is a match that was really played, with the real score.'
	},
	{ field: 'attests_no_players_under_13', label: 'No player in your events is under 13.' },
	{
		field: 'attests_void_and_unverify',
		label: 'OPEN may void your results and take away verification if these are not true.'
	}
] as const;
export type AttestationField = (typeof ATTESTATIONS)[number]['field'];
export const CONFIRM_ALL = 'Confirm all three to send the form.';
export const SEND_FOR_REVIEW = 'Send for review';
export const SEND_ANSWER = 'Send answer';
export const CANCEL = 'Cancel';
/** The one warning before a form that names no club is sent. `button` is the send button. */
export const NO_CLUB_TITLE = "You didn't name a club";
export const noClubText = (name: string, button: string) =>
	`A moderator can verify you only when a club you name has allowed ${name} on OPEN. To send without a club, choose ${button} again.`;
export const SEND_NOTE =
	"You'll confirm it's you with your two-factor method before the form is sent.";
export const REQUEST_SENT = 'Verification request sent';
export const ANSWER_SENT = 'Answer sent';

/** Client checks, keyed as the form's fields. */
export const ENTER_LINK = 'Enter a link that starts with https://.';
export const ENTER_ONE_LINK = 'Give at least one event listing link.';
export const enterCount = (max: number) =>
	`Enter a whole number from 0 to ${max.toLocaleString('en-US')}.`;
export const CHOOSE_METHOD = "Choose how you'll send results.";
export const ENTER_PLATFORM = 'Enter the name of the platform.';
export const NOTE_TOO_LONG = 'Keep the note to 1,000 characters or fewer.';
export const SEND_FAILED = 'The form could not be sent. Try again.';
export const NETWORK_PROBLEM = 'Check your connection, then try again.';
export const SEND_NEEDS_TWO_FACTOR = 'Sending this form needs two-factor sign-in.';

export const alreadyOpen = (name: string) => `${name} already has an open verification request.`;
export const alreadyVerified = (name: string) => `${name} is already verified.`;
export const SEE_THE_REQUEST = 'See the request';
export const NO_OPEN_QUESTION = 'There is no open question to answer, so the form was not sent.';
export const NO_OPEN_QUESTION_WHY = 'The request may have closed, or another admin answered first.';
export const NOT_AN_ADMIN_HERE =
	"You can't send this form. You may no longer be an admin of this organizer.";
export const TWO_FACTOR_TITLE = 'Turn on two-factor sign-in to apply.';
export const TWO_FACTOR_TEXT =
	'Organizer admins need two-factor sign-in, because they act for everyone in their events.';

// The request: its status, the checks, the value to publish and a moderator's question.

export const WAITING_FOR_REVIEW = 'Waiting for review';
export const sentOn = (date: string) =>
	`Sent ${date}. An OPEN moderator reviews it and may ask you a question here. There is no set time for a decision.`;
export const CHECKS_TITLE = 'Checks';
export const CHECKS_TEXT =
	"OPEN checks your links to help the moderator. A check that doesn't pass doesn't refuse the request.";
export const DOMAIN_CHECK = 'Website domain';
export const LISTINGS_CHECK = 'Event listings';
export const CHECK_LABELS = {
	not_run: 'Not checked',
	passed: 'Passed',
	failed: 'Not found'
} as const;
export const lastChecked = (when: string | null) =>
	when === null ? 'Not checked yet' : `Last checked ${when}`;
export const CHECK_AGAIN = 'Check again';
export const CHECKS_RUNNING = 'The checks are running. This can take a minute.';
export const CHECKS_SLOW = "The checks haven't finished yet. Choose Check again in a minute.";
export const checksLimit = (wait: string) =>
	`The checks can run only a few times an hour for each organizer and each account. Try again ${wait}.`;
export const CHECKS_GONE = "This request isn't open any more.";
export const CHECKS_FAILED = 'The checks could not start. Try again.';

export const PUBLISH_TITLE = 'Show you run your website';
export const PUBLISH_TEXT =
	'Optional. If you gave a website, publish this value in one of the two places below, then choose Check again. It lets a moderator see that the website is yours.';
export const PUBLISH_VALUE = 'Value to publish';
export const COPY_VALUE = 'Copy value to publish';
export const VALUE_COPIED = 'Copied';
export const DNS_TITLE = 'Either a DNS TXT record';
export const FILE_TITLE = 'Or a file on your website';
export const EXAMPLE_HOST = 'yourclub.example';

export const QUESTION_TITLE = 'A moderator asked a question';
export const answerBy = (when: string) => `Answer by ${when}.`;
export const QUESTION_CLOSES =
	'If no admin answers by then, the request closes and you can apply again.';
export const ANSWER_BY_UPDATING = 'Answer by updating the form';
export const BACK_TO_REQUEST = 'Verification request';

// Withdrawing an open request (#752, backend#687).

export const WITHDRAW_TITLE = 'Withdraw this request';
export const withdrawText = (name: string) =>
	`Moderators stop reviewing it. Any admin of ${name} can do this, not only the one who sent it. You can send a new request later.`;
export const WITHDRAW = 'Withdraw request';
export const WITHDRAW_DIALOG_TITLE = 'Withdraw this verification request?';
export const WITHDRAW_MEANS =
	'Moderators will stop reviewing it. OPEN keeps the closed request. The organizer stays in Your organizers, and nothing else about it changes.';
export const WITHDRAW_QUESTION = 'The question a moderator asked will need no answer.';
export const WITHDRAW_NEW_REQUEST =
	'You can send a new request, but only a few a day for each organizer, and all its admins share that limit. A new request has a new value to publish for the website check.';
export const WITHDRAWN = 'Verification request withdrawn';
export const WITHDRAW_FAILED = 'The request could not be withdrawn. Try again.';
export const WITHDRAW_GONE = "This request isn't open any more.";
export const WITHDRAW_GONE_WHY =
	'It may have been withdrawn, closed or decided already. Close this to see where it stands.';
export const WITHDRAW_NOT_ADMIN =
	"You can't withdraw this request. You may no longer be an admin of this organizer.";
export const dailyLimit = (wait: string) =>
	`You can't send another request right now. There is a limit on how many verification requests each organizer and each account can send a day. Try again ${wait}.`;
