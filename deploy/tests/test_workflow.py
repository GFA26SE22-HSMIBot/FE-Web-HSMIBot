"""Exercise the Actions shell block with fake SSH/sudo, preserving real stdin forwarding."""
import os
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = (ROOT / '.github/workflows/deploy-frontend.yml').read_text()
RUN = textwrap.dedent(WORKFLOW.split('      - name: Deploy on VPS\n', 1)[1].split('        run: |\n', 1)[1])
FAKE = r'''
import os, pathlib, subprocess, sys
if pathlib.Path(sys.argv[0]).name == 'ssh':
    assert 'BatchMode=yes' in sys.argv
    sys.exit(subprocess.run(['bash', '-e', '-c', sys.argv[-1]]).returncode)
assert sys.argv[1] == '-n', 'sudo must not prompt or consume the streamed script'
if os.environ.get('TEST_SUDO_DENIED') == '1':
    print('sudo: a password is required', file=sys.stderr)
    sys.exit(1)
key, value = sys.argv[2].split('=', 1)
assert key == 'DEPLOY_PATH'
env = dict(os.environ, DEPLOY_PATH=value)
assert sys.argv[3:] == ['bash', '-s']
os.execvpe('bash', ['bash', '-s'], env)
'''


class WorkflowTest(unittest.TestCase):
    def run_workflow(self, *, denied=False, deploy_exit=0):
        with tempfile.TemporaryDirectory(prefix='frontend-workflow-test-') as work:
            root = Path(work)
            (root / 'deploy').mkdir()
            (root / 'bin').mkdir()
            (root / 'deploy/deploy-hsmibot-frontend').write_text(
                'set -eu\n'
                'test "$DEPLOY_PATH" = /opt/hsmibot/frontend-test\n'
                'echo STREAMED_SCRIPT_EXECUTED\n'
                f'exit {deploy_exit}\n')
            for name in ('ssh', 'sudo'):
                stub = root / 'bin' / name
                stub.write_text(f'#!{sys.executable}\n' + FAKE)
                stub.chmod(0o755)
            env = dict(os.environ, PATH=str(root / 'bin') + os.pathsep + os.environ['PATH'],
                       VPS_HOST='fixture.invalid', VPS_USER='fixture', VPS_PORT='6266',
                       DEPLOY_PATH='/opt/hsmibot/frontend-test', TEST_SUDO_DENIED='1' if denied else '0')
            return subprocess.run(['bash', '-e', '-c', RUN], cwd=root, env=env,
                                  capture_output=True, text=True, timeout=5)

    def test_workflow_shell_syntax_and_script_streaming(self):
        syntax = subprocess.run(['bash', '-n'], input=RUN, text=True, capture_output=True)
        self.assertEqual(syntax.returncode, 0, syntax.stderr)
        result = self.run_workflow()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('STREAMED_SCRIPT_EXECUTED', result.stdout)

    def test_sudo_denial_fails_without_running_or_consuming_script(self):
        result = self.run_workflow(denied=True)
        self.assertEqual(result.returncode, 1)
        self.assertNotIn('STREAMED_SCRIPT_EXECUTED', result.stdout)

    def test_remote_deployment_failure_propagates_to_actions(self):
        result = self.run_workflow(deploy_exit=23)
        self.assertEqual(result.returncode, 23)
        self.assertIn('STREAMED_SCRIPT_EXECUTED', result.stdout)


if __name__ == '__main__':
    unittest.main()
