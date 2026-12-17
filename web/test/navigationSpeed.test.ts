import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_NAVIGATION_SPEED,
  LINEAR_MAX,
  LINEAR_MIN,
  formatActiveMissionSpeedLockCopy,
  hasNavigationSpeedChanges,
  isMissionLockingSpeed,
  navigationSpeedChanges,
  navigationSpeedErrors,
} from '../src/features/settings/navigationSpeed';

test('mission linear speed accepts 0.05 through 0.25 and rejects outside that range', () => {
  assert.equal(LINEAR_MIN, 0.05);
  assert.equal(LINEAR_MAX, 0.25);
  assert.deepEqual(navigationSpeedErrors(DEFAULT_NAVIGATION_SPEED, true), {});
  assert.equal(
    navigationSpeedErrors({ ...DEFAULT_NAVIGATION_SPEED, normalMaxLinear: '0.25', restrictedMaxLinear: '0.25' }, true).normalMaxLinear,
    undefined,
  );
  assert.match(
    navigationSpeedErrors({ ...DEFAULT_NAVIGATION_SPEED, normalMaxLinear: '0.26' }, true).normalMaxLinear || '',
    /0\.05 đến 0\.25/,
  );
  assert.match(
    navigationSpeedErrors({ ...DEFAULT_NAVIGATION_SPEED, restrictedMaxLinear: '0.04' }, true).restrictedMaxLinear || '',
    /0\.05 đến 0\.25/,
  );
});

test('restricted speeds cannot exceed unrestricted speeds of the same type', () => {
  const errors = navigationSpeedErrors({
    ...DEFAULT_NAVIGATION_SPEED,
    normalMaxLinear: '0.12',
    restrictedMaxLinear: '0.15',
    normalMaxAngular: '0.30',
    restrictedMaxAngular: '0.40',
  }, true);
  assert.match(errors.restrictedMaxLinear || '', /không được cao hơn/);
  assert.match(errors.restrictedMaxAngular || '', /không được cao hơn/);
});

test('settings page loads house mission speeds from the backend instead of mock values', () => {
  const source = readFileSync(resolve('src/features/settings/pages/SettingsPage.tsx'), 'utf8');
  assert.match(source, /navigationSpeedApi/);
  assert.match(source, /0\.05/);
  assert.match(source, /0\.25/);
  assert.doesNotMatch(source, /localStorage.*navigationSpeed/);
  assert.match(source, /hasSpeedChanges/);
  assert.match(source, /pendingSpeedChanges/);
  assert.match(source, /isRobotRunningMission/);
});

test('hasNavigationSpeedChanges ignores numeric formatting equivalents and detects real edits', () => {
  assert.equal(hasNavigationSpeedChanges(DEFAULT_NAVIGATION_SPEED, { ...DEFAULT_NAVIGATION_SPEED }), false);
  assert.equal(
    hasNavigationSpeedChanges(DEFAULT_NAVIGATION_SPEED, { ...DEFAULT_NAVIGATION_SPEED, normalMaxLinear: '0.2' }),
    false,
  );
  assert.equal(
    hasNavigationSpeedChanges(DEFAULT_NAVIGATION_SPEED, { ...DEFAULT_NAVIGATION_SPEED, normalMaxLinear: '0.18' }),
    true,
  );
  assert.equal(
    hasNavigationSpeedChanges(DEFAULT_NAVIGATION_SPEED, { ...DEFAULT_NAVIGATION_SPEED, restrictedMaxAngular: '' }),
    true,
  );
});

test('navigationSpeedChanges details area, metric, old/new values, and direction for changed fields only', () => {
  const viChanges = navigationSpeedChanges(
    DEFAULT_NAVIGATION_SPEED,
    {
      ...DEFAULT_NAVIGATION_SPEED,
      normalMaxLinear: '0.22',
      restrictedMaxAngular: '0.35',
    },
    true,
  );
  assert.equal(viChanges.length, 2);
  assert.equal(viChanges[0].field, 'normalMaxLinear');
  assert.equal(viChanges[0].areaLabel, 'Khu vực không giới hạn tốc độ');
  assert.equal(viChanges[0].metricLabel, 'Tốc độ di chuyển');
  assert.equal(viChanges[0].oldDisplay, '0.20 m/s');
  assert.equal(viChanges[0].newDisplay, '0.22 m/s');
  assert.equal(viChanges[0].deltaDisplay, 'Tăng 0.02 m/s');
  assert.equal(viChanges[0].direction, 'increase');

  assert.equal(viChanges[1].field, 'restrictedMaxAngular');
  assert.equal(viChanges[1].areaLabel, 'Khu vực giới hạn tốc độ');
  assert.equal(viChanges[1].metricLabel, 'Tốc độ xoay');
  assert.equal(viChanges[1].oldDisplay, '0.50 rad/s');
  assert.equal(viChanges[1].newDisplay, '0.35 rad/s');
  assert.equal(viChanges[1].deltaDisplay, 'Giảm 0.15 rad/s');
  assert.equal(viChanges[1].direction, 'decrease');

  const enChanges = navigationSpeedChanges(
    DEFAULT_NAVIGATION_SPEED,
    { ...DEFAULT_NAVIGATION_SPEED, restrictedMaxLinear: '0.12' },
    false,
  );
  assert.equal(enChanges.length, 1);
  assert.equal(enChanges[0].areaLabel, 'Speed-limited areas');
  assert.equal(enChanges[0].metricLabel, 'Travel speed');
  assert.equal(enChanges[0].deltaDisplay, 'Decreased by 0.03 m/s');
});

test('isMissionLockingSpeed and formatActiveMissionSpeedLockCopy lock active missions cleanly', () => {
  assert.equal(isMissionLockingSpeed('RUNNING'), true);
  assert.equal(isMissionLockingSpeed('paused'), true);
  assert.equal(isMissionLockingSpeed('CANCEL_REQUESTED'), true);
  assert.equal(isMissionLockingSpeed('RECONCILING'), true);
  assert.equal(isMissionLockingSpeed('QUEUED'), false);
  assert.equal(isMissionLockingSpeed('COMPLETED'), false);
  assert.equal(isMissionLockingSpeed('FAILED'), false);
  assert.equal(isMissionLockingSpeed('CANCELED'), false);
  assert.equal(isMissionLockingSpeed(null), false);

  const viNamed = formatActiveMissionSpeedLockCopy({ name: 'Tuần tra phòng khách', status: 'RUNNING' }, true);
  assert.match(viNamed.title, /Tuần tra phòng khách/);
  assert.doesNotMatch(viNamed.title, /RUNNING/);

  const viPaused = formatActiveMissionSpeedLockCopy({ name: 'Kiểm tra bếp', status: 'PAUSED' }, true);
  assert.match(viPaused.title, /tạm dừng/);
  assert.doesNotMatch(viPaused.title, /PAUSED/);

  const enFallback = formatActiveMissionSpeedLockCopy(null, false);
  assert.match(enFallback.title, /performing a mission/);
});
