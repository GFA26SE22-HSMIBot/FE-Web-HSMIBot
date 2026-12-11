"""Execute the deployment Bash with fake system tools: no Docker daemon, SSH or production I/O."""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / 'deploy-hsmibot-frontend'
FAKE = r'''
import os, pathlib, sys
root = pathlib.Path(os.environ['FIXTURE'])
name = pathlib.Path(sys.argv[0]).name
args = sys.argv[1:]
with (root / 'calls').open('a') as log:
    log.write(name + ' ' + ' '.join(args) + '\n')
def flag(name): return (root / name).exists()
def mark(name): (root / name).touch()
if name == 'flock':
    # `-w` is the shared BuildKit lock; the deployment lock uses `-n`. Only the former is injectable.
    if args[:1] == ['-w'] and flag('buildkit-busy'): sys.exit(1)
elif name == 'id': print('0')
elif name == 'stat': print('root' if args[1] == '%U' else '600')
elif name == 'git':
    args = args[2:]
    if args[0] == 'rev-parse': print('a' * 40)
    elif args[0] == 'diff' and flag('dirty'): sys.exit(1)
    elif args[0] == 'pull':
        script = root / 'deploy/deploy-hsmibot-frontend'
        script.write_text(script.read_text().replace('set -Eeuo pipefail\n', 'set -Eeuo pipefail\necho REFRESHED_SCRIPT_EXECUTED\n', 1))
        if os.environ.get('GIT_SSH_COMMAND') == 'test-ssh-preserved': mark('ssh-preserved')
elif name == 'docker':
    if args[0] == 'info': print(str(root))
    elif args[:3] == ['network', 'inspect', 'hsmibot-vision']: sys.exit(1)
    elif args[0] == 'inspect':
        template = args[2]
        if '.Id' in template:
            if flag('candidate'): print('new-id')
            elif flag('old'): print('old-id')
            else: sys.exit(1)
        elif '.Image' in template: print('sha256:old-image true healthy' if '.Running' in template else 'sha256:old-image')
        else: print('true healthy')
    elif args[:2] == ['image', 'inspect']: print('sha256:new-image')
    elif args[0] == 'compose':
        operation = args[7]
        if operation == 'build' and flag('build-fail'): sys.exit(8)
        if operation == 'up':
            if os.environ.get('FRONTEND_IMAGE', '').startswith('hsmibot-frontend:rollback-'):
                if flag('rollback-fail'): sys.exit(12)
                mark('rolled-back')
            else:
                mark('candidate')
                if flag('up-fail'): sys.exit(10)
        elif operation == 'ps': print('old-id' if flag('same-id') else 'new-id')
        elif operation == 'stop': mark('candidate-stopped')
elif name == 'systemctl':
    if args[0] == 'is-active': sys.exit(0 if flag('legacy') else 3)
    elif args[0] == 'stop': (root / 'legacy').unlink(missing_ok=True)
    elif args[0] == 'start': mark('legacy'); mark('legacy-started')
    elif args[0] == 'disable': mark('legacy-disabled')
elif name == 'python3':
    if args and args[0].endswith('retain-frontend-images.py'):
        mark('cleanup-ran')
        if flag('cleanup-fail'):
            print('FE_CLEANUP_WARNING reason=fixture', file=sys.stderr)
            sys.exit(1)
        print('FE_CLEANUP=PASS removed_tags=1 removed_images=1')
        sys.exit(0)
    if flag('candidate-unhealthy'):
        print('FE_HEALTH=FAIL CONTAINER_UNHEALTHY', file=sys.stderr); sys.exit(7)
    if flag('health-fail'):
        print('FE_HEALTH=FAIL ASSET_CONTENT_INVALID', file=sys.stderr); sys.exit(9)
    print('FE_HEALTH=PASS')
'''


class DeployHarness:
    """Runs the real deployment Bash against stub system tools."""

    def run_deploy(self, *flags, **env_overrides):
        with tempfile.TemporaryDirectory(prefix='frontend-deploy-test-') as work:
            root = Path(work)
            for directory in ('.git', 'deploy', 'web', 'bin'):
                (root / directory).mkdir()
            for flag in flags:
                (root / flag).touch()
            (root / 'frontend.env').write_text('PRIVATE_SENTINEL=NEVER_PRINT_THIS_VALUE\n')
            script = root / 'deploy/deploy-hsmibot-frontend'
            script.write_text(SOURCE.read_text().replace('ENV_FILE="/opt/hsmibot/frontend.env"', f'ENV_FILE="{root}/frontend.env"'))
            for command in ('id', 'stat', 'git', 'docker', 'systemctl', 'python3', 'curl', 'sleep', 'flock'):
                stub = root / 'bin' / command
                stub.write_text(f'#!{sys.executable}\n' + FAKE)
                stub.chmod(0o755)
            env = dict(os.environ, FIXTURE=str(root), DEPLOY_PATH=str(root),
                       PATH=str(root / 'bin') + os.pathsep + os.environ['PATH'],
                       GIT_SSH_COMMAND='test-ssh-preserved', FRONTEND_DEPLOY_LOCK=str(root / 'deploy.lock'),
                       FRONTEND_DEPLOY_STATE=str(root / 'state'),
                       BUILDKIT_LOCK=str(root / 'buildkit.lock'), BUILDKIT_LOCK_SECONDS='0')
            env.update(env_overrides)
            env.pop('HSMIBOT_FRONTEND_REFRESHED', None)
            result = subprocess.run(['bash', str(script)], env=env, capture_output=True, text=True, timeout=15)
            output = result.stdout + result.stderr
            calls = (root / 'calls').read_text()
            self.assertNotIn('NEVER_PRINT_THIS_VALUE', output + calls)
            return result.returncode, output, calls, {p.name for p in root.iterdir()}

class DeploymentTest(DeployHarness, unittest.TestCase):
    def test_healthy_deploy_reexecutes_pulled_script_once_and_preserves_environment(self):
        code, output, calls, files = self.run_deploy()
        self.assertEqual(code, 0, output + calls)
        self.assertIn('REFRESHED_SCRIPT_EXECUTED', output)
        self.assertEqual(calls.count('git -C ') - calls.count('rev-parse'), 5)
        self.assertEqual(calls.count(' pull '), 1)
        self.assertIn('ssh-preserved', files)
        self.assertIn('FE_DEPLOY=PASS', output)
        self.assertIn('FE_CLEANUP=PASS', output)
        self.assertIn('cleanup-ran', files)
        self.assertIn('--container-id new-id --image-id sha256:new-image', calls)

    def test_build_failure_leaves_running_service_untouched_and_never_succeeds(self):
        code, output, calls, files = self.run_deploy('build-fail', 'legacy')
        self.assertNotEqual(code, 0)
        self.assertIn('FE_ROLLBACK=NOT_NEEDED', output)
        self.assertNotIn('FE_DEPLOY=PASS', output)
        self.assertNotIn('cleanup-ran', files)
        self.assertNotIn(' up ', calls)
        self.assertNotIn('legacy-started', files)
        self.assertIn('legacy', files)

    def test_cleanup_failure_does_not_rollback_a_successful_deployment(self):
        code, output, calls, files = self.run_deploy('cleanup-fail', 'old')
        self.assertEqual(code, 0, output + calls)
        self.assertIn('FE_DEPLOY=PASS', output)
        self.assertIn('FE_CLEANUP=WARNING deployment remains successful', output)
        self.assertIn('cleanup-ran', files)
        self.assertNotIn('rolled-back', files)

    def test_failed_candidate_is_stopped_before_legacy_service_is_restarted(self):
        code, output, calls, files = self.run_deploy('health-fail', 'legacy')
        self.assertNotEqual(code, 0)
        self.assertIn('FE_ROLLBACK=LEGACY_STARTED', output)
        self.assertIn('candidate-stopped', files)
        self.assertIn('legacy-started', files)
        self.assertLess(calls.index(' stop frontend'), calls.index('systemctl start'))
        self.assertNotIn('legacy-disabled', files)
        self.assertNotIn('FE_DEPLOY=PASS', output)
        self.assertNotIn('cleanup-ran', files)

    def test_failed_candidate_restores_saved_image_and_still_fails_job(self):
        code, output, calls, files = self.run_deploy('health-fail', 'old')
        self.assertNotEqual(code, 0)
        self.assertIn('rolled-back', files)
        self.assertIn('FE_ROLLBACK=PASS', output)
        self.assertNotIn('FE_DEPLOY=PASS', output)
        self.assertLess(calls.index('image tag sha256:old-image'), calls.index(' build --pull'))
        self.assertNotIn('docker image prune', calls)
        self.assertNotIn('docker system prune', calls)
        self.assertNotIn('down', calls)

    def test_no_fallback_reports_unavailable_and_fails(self):
        code, output, calls, files = self.run_deploy('health-fail')
        self.assertNotEqual(code, 0)
        self.assertIn('FE_ROLLBACK=UNAVAILABLE', output)
        self.assertNotIn('FE_DEPLOY=PASS', output)

    def test_unhealthy_candidate_restores_old_image_without_removing_data(self):
        code, output, calls, files = self.run_deploy('candidate-unhealthy', 'old')
        self.assertEqual(code, 7)
        self.assertIn('CONTAINER_UNHEALTHY', output)
        self.assertIn('candidate', files)
        self.assertIn('rolled-back', files)
        self.assertIn('FE_ROLLBACK=PASS previous_image=sha256:old-image', output)
        self.assertIn('up -d --no-build --pull never --force-recreate frontend', calls)
        self.assertNotIn('FE_DEPLOY=PASS', output)
        self.assertNotIn(' down', calls)
        self.assertNotIn('docker volume', calls)
        self.assertNotIn('docker image rm', calls)
        self.assertNotIn('docker system prune', calls)

    def test_rollback_failure_preserves_the_original_failure(self):
        code, output, calls, files = self.run_deploy('health-fail', 'old', 'rollback-fail')
        self.assertEqual(code, 9)
        self.assertIn('FE_ROLLBACK=FAIL', output)
        self.assertNotIn('FE_DEPLOY=PASS', output)

    def test_compose_failure_after_creating_candidate_restores_legacy(self):
        code, output, calls, files = self.run_deploy('up-fail', 'legacy')
        self.assertEqual(code, 10)
        self.assertIn('candidate-stopped', files)
        self.assertIn('FE_ROLLBACK=LEGACY_STARTED', output)
        self.assertNotIn('FE_DEPLOY=PASS', output)

    def test_old_container_cannot_satisfy_new_deploy(self):
        code, output, calls, files = self.run_deploy('old', 'same-id')
        self.assertNotEqual(code, 0)
        self.assertIn('CONTAINER_NOT_RECREATED', output)
        self.assertNotIn('FE_DEPLOY=PASS', output)

    def test_dirty_checkout_stops_before_build(self):
        code, output, calls, files = self.run_deploy('dirty')
        self.assertNotEqual(code, 0)
        self.assertNotIn(' build ', calls)
        self.assertNotIn('FE_DEPLOY=PASS', output)


if __name__ == '__main__':
    unittest.main()


class FreeSpacePreflightTest(DeployHarness, unittest.TestCase):
    """The deployment refuses to start when the disk cannot also hold the rollback image."""

    def test_sufficient_free_space_passes_and_reports_the_measurement(self):
        code, output, calls, files = self.run_deploy()
        self.assertEqual(code, 0, output)
        self.assertIn('FE_PREFLIGHT=PASS', output)
        self.assertIn('free_bytes=', output)

    def test_insufficient_free_space_refuses_before_building_or_replacing_anything(self):
        code, output, calls, files = self.run_deploy(
            'legacy', FRONTEND_MIN_FREE_BYTES=str(1 << 62))
        self.assertNotEqual(code, 0)
        self.assertIn('FE_PREFLIGHT=FAIL insufficient free space', output)
        self.assertIn('nothing was built, replaced or removed', output)
        # Nothing was built, cut over, rolled back or cleaned up, and no image was removed
        # to make room: the running service and its rollback image are untouched.
        self.assertIn('FE_ROLLBACK=NOT_NEEDED', output)
        self.assertNotIn('FE_DEPLOY=PASS', output)
        self.assertNotIn(' build ', calls)
        self.assertNotIn(' up ', calls)
        self.assertNotIn('image rm', calls)
        self.assertNotIn('cleanup-ran', files)
        self.assertIn('legacy', files)

    def test_a_malformed_threshold_refuses_rather_than_deploying_unchecked(self):
        code, output, calls, files = self.run_deploy(FRONTEND_MIN_FREE_BYTES='lots')
        self.assertNotEqual(code, 0)
        self.assertIn('FE_PREFLIGHT=FAIL FRONTEND_MIN_FREE_BYTES must be a byte count', output)
        self.assertNotIn(' build ', calls)


class BuildKitLockRefusalTest(DeployHarness, unittest.TestCase):
    """The Frontend build refuses to run unserialised against the Backend's BuildKit store.

    Both repositories build through one Docker daemon and one default builder, and their deployment
    locks are separate files, so this shared lock is the only thing serialising them. Waiting out
    the timeout and building anyway would make it decorative."""

    def assert_refused_before_building(self, output, code, calls):
        self.assertEqual(code, 1, output)
        self.assertIn("refusing to build unserialised", output)
        self.assertNotIn("FE_BUILDKIT_LOCK=HELD", output)
        # Nothing was built and nothing was replaced: refusing here costs nothing.
        self.assertNotIn("compose build", calls.replace("docker ", ""))
        self.assertNotIn("FE_HEALTH=PASS", output)
        # And no rollback is attempted, because there is nothing to roll back. The refusal is an
        # explicit `exit`, which does not fire the ERR trap, and the cutover never started.
        self.assertNotIn("FE_ROLLBACK", output)
        self.assertNotIn("up -d", calls)

    def test_a_busy_lock_refuses_the_build(self):
        code, output, calls, _ = self.run_deploy("buildkit-busy")
        self.assertIn("FE_BUILDKIT_LOCK=BUSY stage=build", output)
        self.assert_refused_before_building(output, code, calls)

    def test_an_unopenable_lock_refuses_the_build(self):
        code, output, calls, _ = self.run_deploy(BUILDKIT_LOCK="/nonexistent-dir/buildkit.lock")
        self.assertIn("FE_BUILDKIT_LOCK=UNAVAILABLE stage=build", output)
        self.assert_refused_before_building(output, code, calls)

    def test_a_held_lock_is_released_after_the_build(self):
        code, output, _, _files = self.run_deploy()
        self.assertEqual(code, 0, output)
        self.assertIn("FE_BUILDKIT_LOCK=HELD stage=build", output)
        self.assertIn("FE_BUILDKIT_LOCK=RELEASED stage=build", output)
