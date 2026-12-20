import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultField, inheritDefaults, permissionKeys, presetFlags,
  sameDefaults, supportsDefaults, withPreset,
} from '../src/features/family/defaultPermissions';
import type { MemberPermissionView } from '../src/services/houseApi';

const policy = {
  memberLiveViewEnabled: true, memberHistoryEnabled: true, memberMediaEnabled: true,
  memberTeleopEnabled: false, memberMissionRunEnabled: false, memberRobotCommandEnabled: false,
  memberWorkflowManageEnabled: false, revision: 4,
};

test('the four choices preserve the revision and view only restores the three viewing rights', () => {
  for (const [preset, count] of [['monitor', 3], ['monitor_control', 6], ['all_on', 7], ['all_off', 0]] as const) {
    const next = withPreset(policy, preset);
    assert.equal(next.revision, 4);
    assert.equal(Object.values(next).filter(v => v === true).length, count);
    assert.deepEqual(withPreset(next, 'monitor'), policy);
  }
  assert.equal(supportsDefaults({ ...policy, memberTeleopEnabled: undefined! }), false);
  assert.equal(supportsDefaults({ ...policy, revision: -1 }), false);
});

test('all seven defaults update only inherited permissions for every combination', () => {
  const member: MemberPermissionView = {
    ...presetFlags('all_off'), houseMemberId: 1, displayName: 'Mai',
    role: 'MEMBER', hasAccount: true, customized: false, revision: 2,
  };
  const owner = { ...member, ...presetFlags('all_on'), role: 'OWNER' as const };
  const custom = { ...member, customized: true };
  assert.equal(new Set(Object.values(defaultField)).size, 7);
  for (let mask = 0; mask < 128; mask++) {
    const next = { ...policy };
    permissionKeys.forEach((key, i) => { next[defaultField[key]] = !!(mask & (1 << i)); });
    assert.equal(supportsDefaults(next), true);
    assert.equal(sameDefaults(policy, next), mask === 7);
    const result = inheritDefaults([member, custom, owner], next);
    permissionKeys.forEach((key, i) => assert.equal(result[0][key], !!(mask & (1 << i))));
    assert.equal(result[0].revision, 2);
    assert.equal(result[1], custom);
    assert.equal(result[2], owner);
  }
});
