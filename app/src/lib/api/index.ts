import { createApi, type Api } from './client';

export {
	createApi,
	allauthParams,
	ALLAUTH_CLIENT,
	type AgreementsRefusal,
	type Api,
	type BeginCheck
} from './client';
export { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, CSRF_HOST_COOKIE_NAME, readCsrfToken } from './csrf';
export {
	AppError,
	toAppError,
	isAgreementsRequired,
	isAppError,
	isCsrfFailure,
	reauthFlowsOf,
	reauthCodeTypesOf,
	endsSession,
	noWayToConfirm,
	accountChanged,
	waitText,
	failureAdvice,
	loadFailedText,
	ACCOUNT_CHANGED,
	AGREEMENTS_REQUIRED,
	AGREEMENTS_REQUIRED_MESSAGE,
	CLUB_TAKEN_DOWN,
	LINK_NOT_ALLOWED,
	MFA_REQUIRED,
	MFA_REQUIRED_MESSAGE,
	NO_WAY_TO_CONFIRM,
	REAUTH_FAILED_CODE,
	REAUTHENTICATION_REQUIRED
} from './errors';
export type {
	AppErrorFields,
	AppErrorKind,
	AllauthFlow,
	ReauthCodeType,
	ReauthMethod
} from './errors';
export { unwrap } from './unwrap';
export type { components as OpenComponents, paths as OpenPaths } from './generated/open';
export type { components as AllauthComponents, paths as AllauthPaths } from './generated/allauth';

/** The app-wide clients, same-origin. */
export const api = createApi();

/**
 * The one way to swap the client: every service that calls the API takes this option, and uses
 * the app-wide `api` without it. For tests, which need a base URL and a cookie jar in node.
 */
export type ApiOption = { api?: Api };
