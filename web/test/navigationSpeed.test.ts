import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_NAVIGATION_SPEED,
  LINEAR_MAX,
  LINEAR_MIN,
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
});
