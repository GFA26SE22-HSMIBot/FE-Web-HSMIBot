import type { HouseAccessPolicy, MemberPermissionUpdateRequest, MemberPermissionView } from '../../services/houseApi';

type Flags = Omit<MemberPermissionUpdateRequest, 'revision'>;
export type Preset = 'monitor' | 'monitor_control' | 'all_on' | 'all_off';

export const defaultField = {
  liveViewEnabled: 'memberLiveViewEnabled',
  historyEnabled: 'memberHistoryEnabled',
  mediaEnabled: 'memberMediaEnabled',
} as const satisfies Partial<Record<keyof Flags, keyof Omit<HouseAccessPolicy, 'revision'>>>;

export const defaultKeys = Object.keys(defaultField) as (keyof typeof defaultField)[];
export const permissionKeys = [
  ...defaultKeys, 'teleopEnabled', 'missionRunEnabled', 'robotCommandEnabled', 'workflowManageEnabled',
] as const satisfies readonly (keyof Flags)[];
const fields = Object.values(defaultField);

export function supportsDefaults(p: HouseAccessPolicy | null): p is HouseAccessPolicy {
  return !!p && Number.isSafeInteger(p.revision) && p.revision >= 0 &&
    fields.every(field => typeof p[field] === 'boolean');
}

export function sameDefaults(a: HouseAccessPolicy, b: HouseAccessPolicy) {
  return fields.every(field => a[field] === b[field]);
}

export function presetFlags(preset: Preset): Flags {
  const view = preset !== 'all_off';
  const control = preset === 'monitor_control' || preset === 'all_on';
  return {
    liveViewEnabled: view, historyEnabled: view, mediaEnabled: view,
    teleopEnabled: control, missionRunEnabled: control, robotCommandEnabled: control,
    workflowManageEnabled: preset === 'all_on',
  };
}

export function withPreset(policy: HouseAccessPolicy, preset: 'all_on' | 'all_off') {
  const next = { ...policy };
  const flags = presetFlags(preset);
  for (const key of defaultKeys) next[defaultField[key]] = flags[key];
  return next;
}

export function inheritDefaults(members: MemberPermissionView[], policy: HouseAccessPolicy) {
  return members.map(member => {
    if (member.role !== 'MEMBER' || member.customized) return member;
    const next = { ...member, ...presetFlags('all_off') };
    for (const key of defaultKeys) next[key] = policy[defaultField[key]];
    return next;
  });
}
