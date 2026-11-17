"""Offline Docker CLI model for frontend image retention."""

import contextlib
import fcntl
import importlib.util
import io
import json
import re
from pathlib import Path
import subprocess
import tempfile
import unittest


SOURCE = Path(__file__).resolve().parents[1] / "retain-frontend-images.py"
SPEC = importlib.util.spec_from_file_location("frontend_retention", SOURCE)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def image_id(character):
    return "sha256:" + character * 64


# Whole arguments, never substrings: `--filter` legitimately contains `-f`.
FORBIDDEN = {"prune", "-f", "--force", "-v", "--volumes", "volume", "system", "builder", "rmi"}


def assert_bounded_advisory_call(test, call):
    """True for the calls the advisory steps may make, which FORBIDDEN otherwise bans.

    `system df` is read-only. `buildx prune` addresses the BuildKit cache store only and must carry
    exactly one of the two bounds and nothing else -- each bound travels in its own call, because a
    single call carrying both cannot enforce the ceiling. Every other shape stays banned."""
    if tuple(call) == ("docker", "system", "df"):
        return True
    if tuple(call[:4]) == ("docker", "buildx", "prune", "--force"):
        bound = "\x00".join(call[4:])
        test.assertTrue(re.fullmatch(r"--filter\x00until=[0-9]+h", bound)
                        or re.fullmatch(r"--max-used-space=[0-9]+", bound), call)
        return True
    return False


class FakeDocker:
    def __init__(self, current, images, other_containers=()):
        self.current = current
        self.images = images
        self.containers = {
            "frontend-id": {"Id": "frontend-id", "Name": "/hsmibot-frontend",
                            "Image": current, "State": {"Running": True}},
        }
        for index, used_image in enumerate(other_containers):
            self.containers["other-%d" % index] = {
                "Id": "other-%d" % index, "Name": "/other-%d" % index,
                "Image": used_image, "State": {"Running": False},
            }
        self.calls = []

    @staticmethod
    def result(args, code=0, output="", error=""):
        return subprocess.CompletedProcess(args, code, output, error)

    def __call__(self, args, **_kwargs):
        self.calls.append(tuple(args))
        command = args[1:]
        if command[:1] == ["inspect"]:
            value = self.containers.get("frontend-id" if command[1] == "hsmibot-frontend" else command[1])
            if value is None:
                return self.result(args, 1, error="Error: No such object")
            return self.result(args, output=json.dumps([value]))
        if command[:2] == ["image", "inspect"]:
            value = self.images.get(command[2])
            if value is None:
                return self.result(args, 1, error="Error: No such image")
            return self.result(args, output=json.dumps([value]))
        if command[:2] == ["image", "ls"]:
            return self.result(args, output="\n".join(self.images) + "\n")
        if command[:2] == ["ps", "-a"]:
            return self.result(args, output="\n".join(self.containers) + "\n")
        if command[:2] == ["image", "rm"]:
            target = command[2]
            if target.startswith("sha256:"):
                self.images.pop(target, None)
            else:
                for key, value in list(self.images.items()):
                    tags = value.get("RepoTags") or []
                    if target in tags:
                        tags.remove(target)
                        if not tags:
                            self.images.pop(key)
                        break
            return self.result(args, output="Deleted: %s\n" % target)
        if command[:2] == ["system", "df"]:
            if getattr(self, "system_df_fails", False):
                return self.result(args, 1, error="Error: cannot connect")
            return self.result(args, output="TYPE\tTOTAL\tSIZE\tRECLAIMABLE\n"
                                            "Images\t3\t900MB\t300MB\nBuild Cache\t9\t1.5GB\t1.5GB\n")
        if command[:2] == ["buildx", "prune"]:
            if getattr(self, "prune_fails", False):
                return self.result(args, 1, error="Error: cannot connect")
            # Fail one pass only, to prove the two passes succeed and fail independently.
            if getattr(self, "age_pass_fails", False) and "--filter" in args:
                return self.result(args, 1, error="Error: cannot connect")
            if getattr(self, "ceiling_pass_fails", False) and any(
                    a.startswith("--max-used-space=") for a in args):
                return self.result(args, 1, error="Error: cannot connect")
            return self.result(args, output="ID\tRECLAIMABLE\nTotal:\t1.5GB\n")
        return self.result(args, 2, error="unexpected fake Docker command")


class RetentionHarness:
    """Shared fixture: an offline Docker CLI model plus the retention state file."""

    revision = "1" * 40

    def image(self, identifier, tags, revision=None, size=100):
        return {"Id": identifier, "RepoTags": list(tags), "Size": size,
                "Config": {"Labels": {"com.hsmibot.frontend": "true",
                                        "org.opencontainers.image.revision": revision or self.revision}}}

    def state(self, directory, current, previous=None):
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "active.json").write_text(json.dumps({
            "schema_version": "1.0", "service": "hsmibot-frontend", "outcome": "success",
            "current_revision": "2" * 40, "current_image_id": current,
            "previous_successful_image_id": previous,
        }))

    def execute(self, state_dir, fake, current, baseline, **policy):
        output = io.StringIO()
        # The host-wide BuildKit lock lives inside the fixture, so the suite never touches
        # /var/lock and never serialises against a real deployment.
        policy.setdefault("cache_lock_path", str(Path(state_dir).parent / "buildkit.lock"))
        policy.setdefault("cache_lock_seconds", 0)
        result = MODULE.Retention(state_dir, self.revision, current, baseline,
                                  run=fake, out=output, **policy).execute()
        return result, output.getvalue()

class RetentionTest(RetentionHarness, unittest.TestCase):
    def test_success_keeps_current_and_previous_and_removes_older_history(self):
        current, previous, history = map(image_id, "abc")
        images = {
            current: self.image(current, ["hsmibot-frontend:latest"], size=300),
            previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64], size=200),
            history: self.image(history, ["hsmibot-frontend:rollback-" + "c" * 64], size=100),
        }
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            fake = FakeDocker(current, images)
            result, output = self.execute(state_dir, fake, current, previous)
            record = json.loads((state_dir / "active.json").read_text())
        self.assertEqual(result, 0)
        self.assertEqual(set(fake.images), {current, previous})
        self.assertEqual(record["current_image_id"], current)
        self.assertEqual(record["previous_successful_image_id"], previous)
        self.assertIn("before_bytes=600", output)
        self.assertIn("after_bytes=500 reclaimed_bytes=100", output)

    def test_missing_previous_metadata_records_current_and_skips_all_deletion(self):
        current, history = map(image_id, "ad")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  history: self.image(history, ["hsmibot-frontend:rollback-" + "d" * 64])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            fake = FakeDocker(current, images)
            _result, output = self.execute(state_dir, fake, current, history)
            record = json.loads((state_dir / "active.json").read_text())
        self.assertEqual(set(fake.images), {current, history})
        self.assertIsNone(record["previous_successful_image_id"])
        self.assertIn("missing_previous_success_metadata", output)
        self.assertFalse(any(call[1:3] == ("image", "rm") for call in fake.calls))

    def test_current_and_previous_same_image_is_never_removed(self):
        current = image_id("a")
        images = {current: self.image(current, ["hsmibot-frontend:latest"])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, current)
            fake = FakeDocker(current, images)
            self.execute(state_dir, fake, current, current)
        self.assertIn(current, fake.images)
        self.assertFalse(any(call[1:3] == ("image", "rm") for call in fake.calls))

    def test_image_used_by_another_container_is_kept(self):
        current, previous, used = map(image_id, "abe")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64]),
                  used: self.image(used, ["hsmibot-frontend:rollback-" + "e" * 64])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            fake = FakeDocker(current, images, [used])
            _result, output = self.execute(state_dir, fake, current, previous)
        self.assertIn(used, fake.images)
        self.assertIn("reason=used_by_container", output)

    def test_second_cleanup_is_idempotent_and_never_uses_global_prune_or_volumes(self):
        current, previous, history = map(image_id, "abc")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64]),
                  history: self.image(history, ["hsmibot-frontend:rollback-" + "c" * 64])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            fake = FakeDocker(current, images)
            self.execute(state_dir, fake, current, previous)
            first_images = set(fake.images)
            self.execute(state_dir, fake, current, previous)
        self.assertEqual(set(fake.images), first_images)
        for call in fake.calls:
            if assert_bounded_advisory_call(self, call):
                continue
            self.assertFalse(FORBIDDEN & set(call), call)

    def test_unexpected_tag_is_preserved(self):
        current, previous, foreign_tag = map(image_id, "abf")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64]),
                  foreign_tag: self.image(foreign_tag, ["postgres:fixture"])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            fake = FakeDocker(current, images)
            _result, output = self.execute(state_dir, fake, current, previous)
        self.assertIn(foreign_tag, fake.images)
        self.assertIn("reason=unexpected_tags", output)


    def test_redeploying_one_revision_keeps_the_older_rollback_image(self):
        current, history = map(image_id, "a0")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  history: self.image(history, ["hsmibot-frontend:rollback-" + "0" * 64])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, current, history)
            fake = FakeDocker(current, images)
            result, output = self.execute(state_dir, fake, current, current)
            record = json.loads((state_dir / "active.json").read_text())
        self.assertEqual(result, 0)
        self.assertEqual(set(fake.images), {current, history})
        self.assertEqual(record["previous_successful_image_id"], history)
        self.assertIn("reason=previous_successful", output)
        self.assertFalse(any(call[1:3] == ("image", "rm") for call in fake.calls))

    def test_redeploying_the_first_revision_deletes_nothing(self):
        current, history = map(image_id, "a9")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  history: self.image(history, ["hsmibot-frontend:rollback-" + "9" * 64])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, current, None)
            fake = FakeDocker(current, images)
            _result, output = self.execute(state_dir, fake, current, current)
        self.assertEqual(set(fake.images), {current, history})
        self.assertIn("no_distinct_previous_success", output)

    def test_corrupt_metadata_fails_closed_and_deletes_nothing(self):
        current, previous = map(image_id, "ab")
        for content in ("{not json", json.dumps({"schema_version": "1.0", "outcome": "failed"}), "[]"):
            images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                      previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64])}
            with tempfile.TemporaryDirectory() as work:
                state_dir = Path(work) / "state"
                state_dir.mkdir(parents=True)
                (state_dir / "active.json").write_text(content)
                fake = FakeDocker(current, images)
                _result, output = self.execute(state_dir, fake, current, previous)
            self.assertEqual(set(fake.images), {current, previous}, content)
            self.assertIn("FE_CLEANUP=SKIPPED", output)
            self.assertFalse(any(call[1:3] == ("image", "rm") for call in fake.calls), content)

    def test_unverified_current_frontend_fails_closed_before_any_deletion(self):
        current, previous, other = map(image_id, "abc")

        def images():
            return {current: self.image(current, ["hsmibot-frontend:latest"]),
                    previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64]),
                    other: self.image(other, ["hsmibot-frontend:rollback-" + "c" * 64])}

        for break_identity in ("stopped", "wrong_image", "wrong_revision"):
            with tempfile.TemporaryDirectory() as work:
                state_dir = Path(work) / "state"
                self.state(state_dir, previous)
                fake = FakeDocker(current, images())
                if break_identity == "stopped":
                    fake.containers["frontend-id"]["State"]["Running"] = False
                elif break_identity == "wrong_image":
                    fake.containers["frontend-id"]["Image"] = other
                else:
                    fake.images[current]["Config"]["Labels"]["org.opencontainers.image.revision"] = "9" * 40
                with self.assertRaises(MODULE.RetentionError, msg=break_identity):
                    self.execute(state_dir, fake, current, previous)
            self.assertEqual(set(fake.images), set(images()), break_identity)
            self.assertFalse(any(call[1:3] == ("image", "rm") for call in fake.calls), break_identity)

    def test_only_labelled_frontend_images_are_ever_listed(self):
        current, previous, history = map(image_id, "abc")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64]),
                  history: self.image(history, ["hsmibot-frontend:rollback-" + "c" * 64])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            fake = FakeDocker(current, images)
            self.execute(state_dir, fake, current, previous)
        listings = [call for call in fake.calls if call[1:3] == ("image", "ls")]
        self.assertTrue(listings)
        for call in listings:
            self.assertIn("--filter", call)
            self.assertIn("label=com.hsmibot.frontend=true", call)

    def test_metadata_is_written_atomically_and_stays_private(self):
        current, previous = map(image_id, "ab")
        images = {current: self.image(current, ["hsmibot-frontend:latest"]),
                  previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64])}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            self.execute(state_dir, FakeDocker(current, images), current, previous)
            self.assertEqual(sorted(path.name for path in state_dir.iterdir()), ["active.json"])
            self.assertEqual((state_dir / "active.json").stat().st_mode & 0o777, 0o600)
            self.assertEqual(state_dir.stat().st_mode & 0o777, 0o700)

    def test_invalid_deployment_identity_warns_and_exits_one_without_calling_docker(self):
        stream = io.StringIO()
        with contextlib.redirect_stdout(stream):
            code = MODULE.main(["--revision", "not-a-revision", "--current-image", image_id("a"),
                                "--state-dir", "/nonexistent-state-dir"])
        self.assertEqual(code, 1)
        self.assertIn("FE_CLEANUP_WARNING", stream.getvalue())
        self.assertIn("deployment remains successful", stream.getvalue())


if __name__ == "__main__":
    unittest.main()


class AdvisoryStepsTest(RetentionHarness, unittest.TestCase):
    """Bounded build-cache retention and the storage report, after image retention.

    These run only after a verified, successful deployment, and none of them may remove an
    image or container or turn the successful deployment into a failure.
    """

    def deploy(self, **policy):
        current, previous = map(image_id, "ab")
        images = {
            current: self.image(current, ["hsmibot-frontend:latest"], size=300),
            previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64], size=200),
        }
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            fake = FakeDocker(current, images)
            for attribute in ("prune_fails", "system_df_fails", "age_pass_fails", "ceiling_pass_fails"):
                if policy.pop(attribute, False):
                    setattr(fake, attribute, True)
            result, output = self.execute(state_dir, fake, current, previous, **policy)
        self.assertEqual(result, 0, output)
        for call in fake.calls:
            if assert_bounded_advisory_call(self, call):
                continue
            self.assertFalse(FORBIDDEN & set(call), call)
        return fake, output

    def prunes(self, fake):
        return [c for c in fake.calls if c[1:3] == ("buildx", "prune")]

    def test_the_cache_is_bounded_by_default_without_any_configuration(self):
        """The default ceiling is a budget for the whole BuildKit store on the host, which the
        Backend deployment prunes through the same daemon, so it must match the Backend's."""
        fake, output = self.deploy()
        self.assertEqual(self.prunes(fake), [("docker", "buildx", "prune", "--force", "--filter", "until=168h"),
                                             ("docker", "buildx", "prune", "--force", "--max-used-space=8589934592")])
        for name in ("age", "ceiling"):
            self.assertIn("FE_BUILD_CACHE_PASS pass=" + name + " status=PASS exit=0"
                          " reclaimed=1.5GB reclaimed_bytes=1500000000", output)
        self.assertIn("FE_BUILD_CACHE=PASS max_age_hours=168 max_used_bytes=8589934592"
                      " age=PASS ceiling=PASS", output)
        self.assertIn("FE_BUILDKIT_LOCK=HELD stage=cache", output)

    def test_each_bound_is_applied_as_its_own_call_so_the_ceiling_is_enforceable(self):
        """Buildx lifts `until=` into BuildKit's KeepDuration, which restricts which records may be
        deleted at all. A cache the next deployment reuses is never older than the cut-off, so one
        call carrying both bounds would delete nothing and leave the ceiling unenforced."""
        fake, output = self.deploy(cache_max_age_hours=24, cache_max_used_bytes=1024**3)
        self.assertEqual(self.prunes(fake), [("docker", "buildx", "prune", "--force", "--filter", "until=24h"),
                                             ("docker", "buildx", "prune", "--force", "--max-used-space=1073741824")])
        for call in self.prunes(fake):
            self.assertNotIn("--all", call)
            self.assertNotIn("-a", call)
        self.assertEqual(["--filter" in c for c in self.prunes(fake)], [True, False])

    def test_the_operator_can_switch_off_the_policy(self):
        fake, output = self.deploy(cache_enabled=False)
        self.assertIn("FE_BUILD_CACHE=SKIPPED reason=disabled", output)
        self.assertEqual(self.prunes(fake), [])

    def test_an_unbounded_or_tiny_policy_is_refused_and_prunes_nothing(self):
        for policy in ({"cache_max_age_hours": 0}, {"cache_max_age_hours": 99999},
                       {"cache_max_used_bytes": 1024}, {"cache_max_age_hours": None}):
            with self.subTest(policy=policy):
                fake, output = self.deploy(**policy)
                self.assertIn("FE_BUILD_CACHE_WARNING", output)
                self.assertEqual(self.prunes(fake), [])
                self.assertIn("FE_STORAGE_FS which=root", output)

    def test_an_advisory_failure_leaves_the_deployment_successful(self):
        fake, output = self.deploy(prune_fails=True)
        self.assertIn("FE_BUILD_CACHE_WARNING", output)
        self.assertIn("FE_CLEANUP=PASS", output)
        self.assertIn("FE_STORAGE_FS which=root", output)

        fake, output = self.deploy(system_df_fails=True)
        self.assertIn("FE_STORAGE_DOCKER=UNKNOWN", output)
        self.assertIn("FE_BUILD_CACHE=PASS", output)
        self.assertIn("FE_STORAGE_FS which=state", output)

    def test_the_report_covers_docker_storage_and_every_filesystem(self):
        fake, output = self.deploy()
        self.assertIn("FE_STORAGE_DOCKER Images 3 900MB 300MB", output)
        self.assertIn("FE_STORAGE_DOCKER Build Cache 9 1.5GB 1.5GB", output)
        for which in ("root", "state"):
            self.assertIn("FE_STORAGE_FS which=" + which, output)
        self.assertIn("free_bytes=", output)

    def test_the_advisory_steps_keep_current_and_previous_and_remove_no_image(self):
        current, previous = map(image_id, "ab")
        fake, output = self.deploy()
        self.assertEqual(set(fake.images), {current, previous})
        self.assertEqual([c for c in fake.calls if c[1:3] == ("image", "rm")], [])

    def test_a_deployment_with_no_rollback_history_still_bounds_the_cache(self):
        """The path that deliberately deletes nothing must still not let the cache grow."""
        current = image_id("a")
        images = {current: self.image(current, ["hsmibot-frontend:latest"], size=300)}
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            fake = FakeDocker(current, images)
            result, output = self.execute(state_dir, fake, current, "")
        self.assertEqual(result, 0)
        self.assertIn("FE_CLEANUP=SKIPPED reason=no_healthy_baseline", output)
        self.assertIn("FE_BUILD_CACHE=PASS", output)
        self.assertIn("FE_STORAGE_FS which=root", output)
        self.assertEqual(set(fake.images), {current})


class BuildKitLockTest(RetentionHarness, unittest.TestCase):
    """The host-wide lock shared with the Backend deployment.

    Frontend and Backend hold separate deployment locks, so before this they could prune the same
    BuildKit store while the other was building. The lock must never fail a deployment."""

    def deploy(self, **policy):
        current, previous = map(image_id, "ab")
        images = {
            current: self.image(current, ["hsmibot-frontend:latest"], size=300),
            previous: self.image(previous, ["hsmibot-frontend:rollback-" + "b" * 64], size=200),
        }
        with tempfile.TemporaryDirectory() as work:
            state_dir = Path(work) / "state"
            self.state(state_dir, previous)
            fake = FakeDocker(current, images)
            for attribute in ("prune_fails", "age_pass_fails", "ceiling_pass_fails"):
                if policy.pop(attribute, False):
                    setattr(fake, attribute, True)
            policy.setdefault("cache_lock_path", str(Path(work) / "buildkit.lock"))
            policy.setdefault("cache_lock_seconds", 0)
            if policy.pop("hold_lock", False):
                holder = open(policy["cache_lock_path"], "a")
                fcntl.flock(holder, fcntl.LOCK_EX | fcntl.LOCK_NB)
                self.addCleanup(holder.close)
            result, output = self.execute(state_dir, fake, current, previous, **policy)
        self.assertEqual(result, 0, output)
        return fake, output

    def prunes(self, fake):
        return [c for c in fake.calls if c[1:3] == ("buildx", "prune")]

    def test_a_busy_lock_skips_the_prune_and_keeps_the_deployment_successful(self):
        fake, output = self.deploy(hold_lock=True)
        self.assertIn("FE_BUILDKIT_LOCK=BUSY stage=cache", output)
        self.assertIn("FE_BUILD_CACHE=SKIPPED reason=buildkit_lock_busy", output)
        self.assertEqual(self.prunes(fake), [])
        # Image retention and the storage report are unaffected by the cache lock.
        self.assertIn("FE_CLEANUP=PASS", output)
        self.assertIn("FE_STORAGE_FS which=root", output)

    def test_an_unopenable_lock_file_skips_the_prune_with_a_warning(self):
        """The prune gives way whenever the lock cannot be held. This cannot leave the cache
        unbounded for long: `deploy-hsmibot-frontend` refuses to build at all on such a host, so a
        host that reaches this point is one where the lock normally works."""
        fake, output = self.deploy(cache_lock_path="/nonexistent-dir/buildkit.lock")
        self.assertIn("FE_BUILDKIT_LOCK=UNAVAILABLE stage=cache", output)
        self.assertIn("FE_BUILD_CACHE=SKIPPED reason=buildkit_lock_unavailable", output)
        self.assertEqual(self.prunes(fake), [])
        # The deployment itself is untouched: the prune is advisory and already post-success.
        self.assertIn("FE_CLEANUP=PASS", output)

    def test_the_lock_is_released_afterwards(self):
        with tempfile.TemporaryDirectory() as work:
            path = str(Path(work) / "buildkit.lock")
            self.deploy(cache_lock_path=path)
            probe = open(path, "a")
            self.addCleanup(probe.close)
            fcntl.flock(probe, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_one_failing_pass_never_hides_the_other_s_result(self):
        for failing, surviving in (("age", "ceiling"), ("ceiling", "age")):
            with self.subTest(failing=failing):
                fake, output = self.deploy(**{failing + "_pass_fails": True})
                self.assertIn("FE_BUILD_CACHE_WARNING pass=" + failing
                              + " status=FAIL exit=nonzero reclaimed_bytes=0", output)
                self.assertIn("FE_BUILD_CACHE_PASS pass=" + surviving + " status=PASS exit=0"
                              " reclaimed=1.5GB reclaimed_bytes=1500000000", output)
                self.assertIn("FE_BUILD_CACHE=PARTIAL", output)
                self.assertEqual(len(self.prunes(fake)), 2)

    def test_both_passes_failing_is_reported_as_a_failure_not_a_pass(self):
        fake, output = self.deploy(prune_fails=True)
        self.assertIn("FE_BUILD_CACHE=FAIL", output)
        self.assertNotIn("FE_BUILD_CACHE=PASS", output)
        self.assertIn("FE_CLEANUP=PASS", output)

    def test_sizes_docker_may_print_are_converted_to_bytes_and_bad_ones_are_not_invented(self):
        for text, expected in (("1.5GB", 1500000000), ("0B", 0), ("512MB", 512000000),
                               ("1.5GiB", 1610612736), ("2kB", 2000)):
            with self.subTest(text=text):
                self.assertEqual(MODULE.size_bytes(text), expected)
        for text in ("unreported", "", None, "lots", "1.5", "GB"):
            with self.subTest(text=text):
                self.assertIsNone(MODULE.size_bytes(text))
