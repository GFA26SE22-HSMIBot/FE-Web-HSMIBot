import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultField, defaultKeys, inheritDefaults, permissionKeys, presetFlags,
  sameDefaults, supportsDefaults, withPreset,
} from '../src/features/family/defaultPermissions';
import type { MemberPermissionView } from '../src/services/houseApi';

const policy = {
  memberLiveViewEnabled: true, memberHistoryEnabled: true, memberMediaEnabled: true,
  revision: 4,
};

test('the house policy accepts three viewing permissions and retains the revision', () => {
  assert.ok(supportsDefaults(policy));
  assert.equal(supportsDefaults({ ...policy, memberHistoryEnabled: undefined! }), false);
  assert.equal(supportsDefaults({ ...policy, revision: -1 }), false);
  const off = withPreset(policy, 'all_off');
  assert.deepEqual(off, {memberLiveViewEnabled:false, memberHistoryEnabled:false, memberMediaEnabled:false, revision:4});
  assert.deepEqual(withPreset(off, 'all_on'), policy);
});

test('individual permission presets still manage seven switches', () => {
  for (const [preset, count] of [['monitor', 3], ['monitor_control', 6], ['all_on', 7], ['all_off', 0]] as const) {
    assert.equal(Object.values(presetFlags(preset)).filter(Boolean).length, count);
  }
});

test('only members without overrides inherit the three defaults', () => {
  const member: MemberPermissionView = {
    ...presetFlags('all_off'), houseMemberId: 1, displayName: 'Mai',
    role: 'MEMBER', hasAccount: true, customized: false, revision: 2,
  };
  const owner = { ...member, ...presetFlags('all_on'), role: 'OWNER' as const };
  const custom = { ...member, ...presetFlags('all_on'), customized: true };
  assert.equal(new Set(Object.values(defaultField)).size, 3);
  for (let mask = 0; mask < 8; mask++) {
    const next = { ...policy };
    defaultKeys.forEach((key, i) => { next[defaultField[key]] = !!(mask & (1 << i)); });
    assert.equal(supportsDefaults(next), true);
    assert.equal(sameDefaults(policy, next), mask === 7);
    const result = inheritDefaults([member, custom, owner], next);
    permissionKeys.forEach((key, i) => assert.equal(result[0][key], !!(mask & (1 << i))));
    assert.equal(result[0].revision, 2);
    assert.equal(result[1], custom);
    assert.equal(result[2], owner);
  }
});
