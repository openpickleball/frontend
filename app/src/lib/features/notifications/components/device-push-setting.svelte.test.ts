import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import {
	DevicePush,
	type DevicePushApi,
	type DevicePushStatus,
	type PushPlatform
} from '../device-push.svelte.js';
import { DEVICE_PUSH_COPY as COPY } from '../push-wording.js';
import DevicePushSetting from './device-push-setting.svelte';

const platform: PushPlatform = {
	supported: () => true,
	ios: () => false,
	standalone: () => false,
	permission: () => 'default',
	requestPermission: async () => 'default',
	pushManager: async () => null
};

function pushAt(status: DevicePushStatus) {
	const calls: DevicePushApi = {
		config: async () => ({ enabled: true, publicKey: null }),
		register: async () => {},
		remove: async () => {}
	};
	const push = new DevicePush(platform, calls);
	push.status = status;
	push.turnOn = vi.fn(async () => {});
	push.turnOff = vi.fn(async () => {});
	return push;
}

const theSwitch = () => page.getByRole('switch', { name: COPY.label });

describe('DevicePushSetting', () => {
	it.each(['checking', 'hidden', 'unavailable'] as const)(
		'shows nothing while %s',
		async (status) => {
			render(DevicePushSetting, { push: pushAt(status) });
			await expect
				.element(page.getByRole('heading', { name: COPY.section }))
				.not.toBeInTheDocument();
			expect(theSwitch().elements()).toHaveLength(0);
		}
	);

	it('is a switch that is off, and turns on when picked', async () => {
		const push = pushAt('off');
		render(DevicePushSetting, { push });
		await expect.element(page.getByRole('heading', { name: COPY.section })).toBeVisible();
		await expect.element(theSwitch()).not.toBeChecked();
		await expect.element(theSwitch()).toHaveAccessibleDescription(COPY.description);
		await theSwitch().click();
		expect(push.turnOn).toHaveBeenCalledOnce();
	});

	it('is a switch that is on, and turns off when picked', async () => {
		const push = pushAt('on');
		render(DevicePushSetting, { push });
		await expect.element(theSwitch()).toBeChecked();
		await theSwitch().click();
		expect(push.turnOff).toHaveBeenCalledOnce();
	});

	it('stays off when turning on did not work', async () => {
		const push = pushAt('off');
		render(DevicePushSetting, { push });
		await theSwitch().click();
		await expect.element(theSwitch()).not.toBeChecked();
	});

	it('is disabled with the browser note when the browser blocks notifications', async () => {
		render(DevicePushSetting, { push: pushAt('blocked') });
		await expect.element(theSwitch()).toBeDisabled();
		await expect
			.element(theSwitch())
			.toHaveAccessibleDescription(`${COPY.description} ${COPY.blocked}`);
	});

	it('gives the Home Screen steps on an iPhone in the browser, with no switch', async () => {
		render(DevicePushSetting, { push: pushAt('ios-install') });
		await expect.element(page.getByText(COPY.iosInstall)).toBeVisible();
		expect(theSwitch().elements()).toHaveLength(0);
	});

	it('says when turning on or off failed', async () => {
		const push = pushAt('off');
		push.error = 'turn-on';
		render(DevicePushSetting, { push });
		await expect.element(page.getByText(COPY.turnOnFailed)).toBeVisible();
		push.error = 'turn-off';
		await expect.element(page.getByText(COPY.turnOffFailed)).toBeVisible();
	});
});
