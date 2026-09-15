import auth from './auth.json';
import common from './common.json';
import status from './status.json';
import workflow from './workflow.json';
import scheduler from './scheduler.json';
import slam from './slam.json';
import patrol from './patrol.json';
import face from './face.json';
import fire from './fire.json';
import incidents from './incidents.json';
import telemetry from './telemetry.json';
import settings from './settings.json';
import user from './user.json';

export const vi = {
  auth,
  common,
  status,
  workflow,
  scheduler,
  slam,
  patrol,
  face,
  fire,
  incidents,
  telemetry,
  settings,
  user,
  // Flattened for root key access
  ...common,
  ...status,
  ...auth,
  ...workflow,
  ...scheduler,
  ...slam,
  ...patrol,
  ...face,
  ...fire,
  ...incidents,
  ...telemetry,
  ...settings,
  ...user,
};

export default vi;
