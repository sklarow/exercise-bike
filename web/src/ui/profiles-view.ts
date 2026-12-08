import type { ProfileElements } from './elements';
import { profileCardModel } from './profiles/presenter';
import type { ViewState } from './types';

function localTodayKey(): string {
  const now = new Date();
  return `${String(now.getFullYear()).padStart(4, '0')}-${String(
    now.getMonth() + 1,
  ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function profileTile(
  profileId: string,
  initials: string,
  name: string,
  meta: string,
  vibe: string,
  active: boolean,
): HTMLElement {
  const tile = document.createElement('article');
  tile.className = `profile-tile${active ? ' active' : ''}`;
  tile.dataset.vibe = vibe;

  const select = document.createElement('button');
  select.type = 'button';
  select.className = 'profile-select';
  select.dataset.profileId = profileId;
  select.dataset.action = 'select';
  select.setAttribute('aria-label', `${name}${active ? ', active profile' : ''}`);

  const avatar = document.createElement('span');
  avatar.className = 'profile-avatar profile-avatar-large';
  avatar.textContent = initials;
  const nameEl = document.createElement('span');
  nameEl.className = 'profile-name';
  nameEl.textContent = name;
  const metaEl = document.createElement('span');
  metaEl.className = 'profile-meta';
  metaEl.textContent = meta;
  select.append(avatar, nameEl, metaEl);
  if (active) {
    const badge = document.createElement('span');
    badge.className = 'profile-active-badge';
    badge.textContent = 'Active';
    select.append(badge);
  }

  const actions = document.createElement('div');
  actions.className = 'profile-actions';
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'dashboard-link';
  edit.dataset.profileId = profileId;
  edit.dataset.action = 'edit';
  edit.textContent = 'Edit';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'dashboard-link profile-delete-link';
  remove.dataset.profileId = profileId;
  remove.dataset.action = 'delete';
  remove.textContent = 'Delete';
  actions.append(edit, remove);

  tile.append(select, actions);
  return tile;
}

function addTile(): HTMLElement {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'profile-tile profile-add-tile';
  tile.dataset.action = 'add';
  const icon = document.createElement('span');
  icon.className = 'profile-add-icon';
  icon.textContent = '+';
  const label = document.createElement('span');
  label.className = 'profile-name';
  label.textContent = 'Add profile';
  const meta = document.createElement('span');
  meta.className = 'profile-meta';
  meta.textContent = 'Create another rider';
  tile.append(icon, label, meta);
  return tile;
}

export function renderProfiles(
  els: ProfileElements,
  state: ViewState,
): void {
  if (els.profilesView.hidden) return;
  const todayKey = state.dashboard?.summary.todayKey ?? localTodayKey();
  const profiles = state.profiles ?? [];
  const tiles = profiles.map((profile) => {
    const model = profileCardModel(
      profile,
      profile.id === state.activeProfileId,
      todayKey,
    );
    return profileTile(
      profile.id,
      model.initials,
      model.name,
      model.meta,
      profile.vibeTheme,
      model.active,
    );
  });
  const empty = profiles.length === 0;
  els.grid.replaceChildren(...(empty ? tiles : [...tiles, addTile()]));
  els.grid.hidden = empty;
  els.empty.hidden = !empty;
  els.hint.hidden = empty;
}
