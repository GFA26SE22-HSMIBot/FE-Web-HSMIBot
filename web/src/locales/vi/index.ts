import auth from './auth.json';
import common from './common.json';
import slam from './slam.json';
import patrol from './patrol.json';
import face from './face.json';
import fire from './fire.json';
import user from './user.json';

export const vi = {
  auth,
  common,
  slam,
  patrol,
  face,
  fire,
  user,
  // Combined flattened for direct key access
  ...common,
  ...auth,
  ...slam,
  ...patrol,
  ...face,
  ...fire,
  ...user,
};

export default vi;
