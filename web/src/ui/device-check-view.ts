import { initialsForName } from '../../../src/domain/profile/schema';
import type { DeviceCheckElements } from './elements';
import { vibeClass } from './dashboard/presenter';
import type { ViewState } from './types';

export function renderDeviceCheck(
  els: DeviceCheckElements,
  state: ViewState,
): void {
  const view = state.deviceCheck;
  const visible = view?.visible === true;
  els.deviceCheck.hidden = !visible;
  if (!visible) return;

  const profile = state.activeProfile;
  els.avatar.textContent = profile ? initialsForName(profile.name) : '—';
  els.avatar.className = profile
    ? `profile-avatar ${vibeClass(profile.vibeTheme)}`
    : 'profile-avatar';
  els.title.textContent = 'Ready to ride?';
  els.subtitle.textContent = profile
    ? `${profile.name} · saved devices`
    : 'Saved devices';
  els.status.textContent = view.attempting
    ? 'Looking for saved devices…'
    : view.message ?? '';

  const simulated = state.simulated === true;
  const bikeConnected = state.connection === 'connected';
  els.bikeName.textContent = simulated
    ? 'Simulated bike'
    : profile?.devices.bikeName ??
      (profile?.devices.bikeId ? 'Saved bike' : 'No saved bike');
  els.bikeState.textContent = bikeConnected
    ? 'Connected'
    : state.connection === 'connecting'
      ? 'Connecting…'
      : profile?.devices.bikeId
        ? 'Saved · tap Reconnect'
        : 'Not paired';
  els.bikeReconnect.textContent = profile?.devices.bikeId
    ? 'Reconnect'
    : 'Connect bike';
  els.bikeReconnect.disabled = simulated || state.connection === 'connecting';

  const skipped =
    state.strap?.skipped === true ||
    profile?.heartRatePreference === 'skip';
  const strapConnected = state.strap?.connection === 'connected';
  els.heartRateName.textContent = simulated
    ? 'Simulated strap'
    : profile?.devices.heartRateName ??
      (profile?.devices.heartRateId ? 'Saved strap' : 'No saved strap');
  els.heartRateState.textContent = skipped
    ? 'No HR monitor'
    : strapConnected
      ? 'Connected'
      : state.strap?.connection === 'connecting'
        ? 'Connecting…'
        : profile?.devices.heartRateId
          ? 'Saved · tap Reconnect'
          : 'Not paired';
  els.heartRateReconnect.textContent = skipped
    ? 'Enable HR'
    : profile?.devices.heartRateId
      ? 'Reconnect'
      : 'Connect strap';
  els.heartRateReconnect.disabled =
    simulated || state.strap?.connection === 'connecting';
  els.noHeartRate.textContent = skipped
    ? 'Enable HR monitor'
    : 'Ride without HR monitor';
  els.pairBike.disabled = simulated;
  els.pairHeartRate.disabled = simulated;
  els.sheet.setAttribute('aria-busy', String(view.attempting === true));
}
