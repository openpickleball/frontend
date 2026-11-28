import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import {
	BREACHED_PASSWORD_MESSAGE,
	PASSWORD_BREACHED,
	passwordRuleMessage
} from './password-rules';

function validation(
	fields: Record<string, string[]>,
	fieldCodes?: Record<string, string[]>
): AppError {
	return new AppError({
		kind: 'validation',
		status: 400,
		code: 'invalid',
		message: 'm',
		fields,
		...(fieldCodes ? { fieldCodes } : {})
	});
}

describe('passwordRuleMessage', () => {
	it('uses the backend code for a breached password', () => {
		expect(PASSWORD_BREACHED).toBe('password_breached');
	});

	it('reads in plain words, naming no service', () => {
		expect(BREACHED_PASSWORD_MESSAGE).toBe(
			'This password has shown up in a data breach, so others may know it. Choose a different one.'
		);
	});

	it('shows our own copy for a breached password alone', () => {
		const error = validation(
			{ password: ['This password has appeared in a data breach.'] },
			{ password: ['password_breached'] }
		);
		expect(passwordRuleMessage(error)).toBe(BREACHED_PASSWORD_MESSAGE);
	});

	it('puts the breached message ahead of another rule', () => {
		const error = validation(
			{ password: ['This password is too common.', 'Breached.'] },
			{ password: ['password_too_common', 'password_breached'] }
		);
		expect(passwordRuleMessage(error)).toBe(BREACHED_PASSWORD_MESSAGE);
	});

	it('shows the first backend message for another rule', () => {
		const error = validation(
			{ password: ['This password is too short.', 'This password is too common.'] },
			{ password: ['password_too_short', 'password_too_common'] }
		);
		expect(passwordRuleMessage(error)).toBe('This password is too short.');
	});

	it('shows the backend message when the codes are missing', () => {
		expect(passwordRuleMessage(validation({ password: ['Too short.'] }))).toBe('Too short.');
	});

	it('is undefined when the password field has no error', () => {
		const error = validation({ email: ['Bad email.'] }, { email: ['invalid'] });
		expect(passwordRuleMessage(error)).toBeUndefined();
	});

	it('reads a field with another name', () => {
		const error = validation(
			{ password: ['Too short.'], new_password: ['Breached.'] },
			{ password: ['password_too_short'], new_password: ['password_breached'] }
		);
		expect(passwordRuleMessage(error, 'new_password')).toBe(BREACHED_PASSWORD_MESSAGE);
		expect(passwordRuleMessage(validation({ password: ['Too short.'] }), 'new_password')).toBe(
			undefined
		);
	});
});
