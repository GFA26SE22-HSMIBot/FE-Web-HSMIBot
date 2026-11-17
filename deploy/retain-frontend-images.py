#!/usr/bin/env python3
"""Record a successful frontend deployment and retain only current + previous successful images.

Called by deploy-hsmibot-frontend while that script still owns its deployment flock. Docker volumes,
build cache and unrelated images are never addressed. A missing/invalid prior success record warms the
metadata with the new current image but deliberately skips deletion for this deployment.
"""

import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time


def human(value):
    """Byte count as `df -h` would print it. Reporting only; nothing branches on this."""
    if type(value) is not int or value < 0:
        return "unknown"
    size = float(value)
    for unit in ("B", "KiB", "MiB", "GiB", "TiB"):
        if size < 1024 or unit == "TiB":
            return ("%d%s" if unit == "B" else "%.1f%s") % (size, unit)
        size /= 1024


BUILDKIT_LOCK_PATH = "/var/lock/hsmibot-buildkit.lock"
# Docker prints sizes in decimal units; accept the binary spellings too in case a client differs.
SIZE_UNITS = {"b": 1, "kb": 1000, "mb": 1000**2, "gb": 1000**3, "tb": 1000**4,
              "kib": 1024, "mib": 1024**2, "gib": 1024**3, "tib": 1024**4}


def size_bytes(text):
    """`1.5GB` back to a byte count, or None when the text is not a size. Docker rounds to one
    decimal before printing, so this recovers the rounded figure. Reporting only."""
    match = re.fullmatch(r"\s*([0-9]+(?:\.[0-9]+)?)\s*([kKmMgGtT]i?[bB]|[bB])\s*", text or "")
    return int(float(match.group(1)) * SIZE_UNITS[match.group(2).lower()]) if match else None


def buildkit_lock(path, seconds, log, stage):
    """Take the host-wide lock guarding the shared BuildKit store, or report why not.

    Frontend and Backend hold separate deployment locks, so nothing stopped them from building and
    pruning the same BuildKit cache store at the same time. Returns `(handle, status)` with status
    HELD, BUSY or UNAVAILABLE; refusing is the caller's decision.

    The build (in `deploy-hsmibot-frontend`) refuses on either failure, since neither "the Backend
    is building right now" nor "this host cannot serialise at all" may be bypassed silently, and
    nothing has been mutated at that point. The prune here gives way on either failure instead: the
    deployment has already succeeded, so pruning on the next one is harmless, and a host where the
    lock is unavailable never got as far as building."""
    try:
        handle = open(path, "a")
    except OSError as exc:
        log("FE_BUILDKIT_LOCK=UNAVAILABLE stage=%s path=%s reason=%s" % (stage, path, exc))
        return None, "UNAVAILABLE"
    deadline = time.monotonic() + max(0, seconds)
    while True:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            log("FE_BUILDKIT_LOCK=HELD stage=%s path=%s" % (stage, path))
            return handle, "HELD"
        except BlockingIOError:
            if time.monotonic() >= deadline:
                handle.close()
                log("FE_BUILDKIT_LOCK=BUSY stage=%s path=%s waited_seconds=%d"
                    % (stage, path, int(max(0, seconds))))
                return None, "BUSY"
            time.sleep(1)


IMAGE_ID = re.compile(r"sha256:[0-9a-f]{64}")
REVISION = re.compile(r"[0-9a-f]{40}")
ROLLBACK_TAG = re.compile(r"hsmibot-frontend:rollback-[0-9a-f]{64}")


class RetentionError(Exception):
    pass


class Retention:
    def __init__(self, state_dir, revision, expected_image, baseline_image, run=subprocess.run, out=None,
                 cache_max_age_hours=168, cache_max_used_bytes=8 * 1024**3, cache_enabled=True,
                 cache_lock_path=BUILDKIT_LOCK_PATH, cache_lock_seconds=60):
        self.cache_max_age_hours = cache_max_age_hours
        self.cache_max_used_bytes = cache_max_used_bytes
        self.cache_lock_path = cache_lock_path
        self.cache_lock_seconds = cache_lock_seconds
        self.cache_enabled = cache_enabled
        self.state_dir = Path(state_dir)
        self.state_file = self.state_dir / "active.json"
        self.revision = revision
        self.expected_image = expected_image
        self.baseline_image = baseline_image or None
        self.run = run
        self.out = out or sys.stdout

    def log(self, message):
        print(message, file=self.out, flush=True)

    def docker(self, *args, allow_missing=False):
        try:
            result = self.run(["docker", *args], capture_output=True, text=True, timeout=30)
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise RetentionError("docker unavailable") from exc
        if result.returncode:
            if allow_missing and "No such" in result.stderr:
                return None
            raise RetentionError("docker command failed: " + " ".join(args[:2]))
        return result.stdout

    def inspect_container(self, name):
        raw = self.docker("inspect", name)
        try:
            value = json.loads(raw)[0]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise RetentionError("invalid container inspection") from exc
        return value

    def inspect_image(self, image_id, allow_missing=False):
        raw = self.docker("image", "inspect", image_id, allow_missing=allow_missing)
        if raw is None:
            return None
        try:
            value = json.loads(raw)[0]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise RetentionError("invalid image inspection") from exc
        return value

    def prior_previous(self):
        if self.baseline_image is None:
            return None, "no_healthy_baseline"
        try:
            value = json.loads(self.state_file.read_text())
        except FileNotFoundError:
            return None, "missing_previous_success_metadata"
        except (OSError, ValueError):
            return None, "invalid_previous_success_metadata"
        valid = (isinstance(value, dict) and value.get("schema_version") == "1.0" and
                 value.get("outcome") == "success" and IMAGE_ID.fullmatch(str(value.get("current_image_id", ""))) and
                 REVISION.fullmatch(str(value.get("current_revision", ""))) and
                 value.get("current_image_id") == self.baseline_image)
        if not valid:
            return None, "previous_success_metadata_mismatch"
        if self.baseline_image == self.expected_image:
            # Rebuilding the same revision yields the same image id, so the recorded rollback
            # candidate is still the previous distinct success. Never let it become the current image.
            inherited = str(value.get("previous_successful_image_id") or "")
            if not IMAGE_ID.fullmatch(inherited):
                return None, "no_distinct_previous_success"
            return inherited, "inherited"
        return self.baseline_image, "verified"

    def save(self, current, previous):
        self.state_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.chmod(self.state_dir, 0o700)
        value = {"schema_version": "1.0", "service": "hsmibot-frontend", "outcome": "success",
                 "current_revision": self.revision, "current_image_id": current,
                 "previous_successful_image_id": previous}
        temporary = self.state_file.with_suffix(".tmp")
        temporary.write_text(json.dumps(value, sort_keys=True, indent=2) + "\n")
        temporary.chmod(0o600)
        temporary.replace(self.state_file)

    def owned_images(self):
        raw = self.docker("image", "ls", "-a", "--no-trunc", "-q",
                          "--filter", "label=com.hsmibot.frontend=true")
        result = []
        for image_id in raw.split():
            if IMAGE_ID.fullmatch(image_id) and image_id not in result:
                result.append(image_id)
        return result

    def container_images(self):
        result = set()
        for container_id in self.docker("ps", "-a", "-q", "--no-trunc").split():
            value = self.inspect_container(container_id)
            image_id = value.get("Image")
            if IMAGE_ID.fullmatch(str(image_id or "")):
                result.add(image_id)
        return result

    def storage(self, image_ids):
        total = 0
        for image_id in image_ids:
            image = self.inspect_image(image_id, allow_missing=True)
            if image is not None:
                size = image.get("Size")
                if type(size) is not int or size < 0:
                    raise RetentionError("invalid image size")
                total += size
        return total

    def advisory(self):
        """Bounded cache retention and the storage report, after image retention has finished.
        Each is independent and advisory: the deployment has already succeeded and been verified,
        so a failure here is reported and nothing is retried or removed."""
        for step, warning in ((self.build_cache, "FE_BUILD_CACHE_WARNING"),
                              (self.storage_report, "FE_STORAGE_WARNING")):
            try:
                step()
            except Exception as exc:
                self.log("%s reason=%s; deployment remains successful" % (warning, exc))
        return 0

    def build_cache(self):
        """Bounded build-cache retention. `docker compose build` uses BuildKit, so this store grows
        with every deployment. `buildx prune` addresses the cache only and can never reach an image,
        container, volume or backup, whatever the arguments.

        The two bounds are applied as two separate calls, because combining them into one disables
        the ceiling: Buildx lifts `until=<h>h` into BuildKit's KeepDuration, and BuildKit only
        considers a record whose last-used time is older than that cut-off, then stops as soon as a
        pass frees nothing -- however far over the ceiling the store is. A cache reused by every
        deployment is never that old. The ceiling on its own puts BuildKit in its space-reclaiming
        mode, evicting least-recently-used records until the store fits.

        The ceiling is a budget for the whole BuildKit store on the host, not for this repository:
        the Backend deployment builds through the same daemon and default builder, so it prunes the
        same cache. Both ceilings have to agree; see deploy/README.md."""
        if not self.cache_enabled:
            self.log("FE_BUILD_CACHE=SKIPPED reason=disabled")
            return
        hours, cap = self.cache_max_age_hours, self.cache_max_used_bytes
        if type(hours) is not int or not 1 <= hours <= 8760 or type(cap) is not int or cap < 512 * 1024**2:
            raise RetentionError("build cache policy out of range")
        # Never prune while the Backend builds through the same store: that is exactly the window
        # where a prune would evict cache a running build is about to reuse. Pruning is advisory and
        # the deployment has already succeeded by now, so a lock that cannot be held -- busy or
        # unavailable -- skips the prune with a warning instead of failing anything. The build
        # already refused to run unserialised, so an unavailable lock cannot reach this far and
        # leave the cache permanently unbounded.
        handle, status = buildkit_lock(self.cache_lock_path, self.cache_lock_seconds, self.log, "cache")
        if handle is None:
            self.log("FE_BUILD_CACHE=SKIPPED reason=buildkit_lock_%s;"
                     " nothing pruned, the next deployment applies the same bounds" % status.lower())
            return
        # `--max-used-space` is the ceiling allowed to remain. It is NOT the renamed `--keep-storage`:
        # Buildx renamed that one to `--reserved-space`, a floor to keep rather than a ceiling to
        # enforce, so it would never bound growth. `--force` only answers the confirmation prompt.
        # Each pass is reported and fails on its own, so one failure never hides the other's result.
        outcomes = []
        try:
            for name, bound in (("age", ("--filter", "until=%dh" % hours)),
                                ("ceiling", ("--max-used-space=%d" % cap,))):
                try:
                    output = self.docker("buildx", "prune", "--force", *bound)
                except RetentionError as exc:
                    outcomes.append("%s=FAIL" % name)
                    self.log("FE_BUILD_CACHE_WARNING pass=%s status=FAIL exit=nonzero reclaimed_bytes=0"
                             " reason=%s; the other pass still runs and the deployment remains successful"
                             % (name, exc))
                    continue
                total = re.search(r"(?im)^Total:\s*(.+)$", output or "")
                text = total.group(1).strip() if total else "unreported"
                size = size_bytes(text)
                outcomes.append("%s=PASS" % name)
                self.log("FE_BUILD_CACHE_PASS pass=%s status=PASS exit=0 reclaimed=%s reclaimed_bytes=%s"
                         % (name, text, size if size is not None else "unreported"))
        finally:
            handle.close()
            self.log("FE_BUILDKIT_LOCK=RELEASED stage=cache")
        statuses = [outcome.rpartition("=")[2] for outcome in outcomes]
        overall = "PASS" if statuses == ["PASS", "PASS"] else ("FAIL" if "PASS" not in statuses else "PARTIAL")
        self.log("FE_BUILD_CACHE=%s max_age_hours=%d max_used_bytes=%d %s"
                 % (overall, hours, cap, " ".join(outcomes)))

    def storage_report(self):
        """Docker's own storage breakdown plus free space per filesystem: the `df -h /` of the
        report. `system df` is read-only; it reports and reclaims nothing."""
        try:
            for line in (self.docker("system", "df") or "").splitlines():
                if line.strip():
                    self.log("FE_STORAGE_DOCKER " + " ".join(line.split()))
        except RetentionError as exc:
            self.log("FE_STORAGE_DOCKER=UNKNOWN reason=%s" % exc)
        for label, path in (("root", "/"), ("state", self.state_dir)):
            try:
                usage = shutil.disk_usage(path)
            except OSError as exc:
                self.log("FE_STORAGE_FS=UNKNOWN which=%s reason=%s" % (label, exc))
                continue
            self.log("FE_STORAGE_FS which=%s path=%s total=%s used=%s free=%s free_bytes=%d"
                     % (label, path, human(usage.total), human(usage.total - usage.free),
                        human(usage.free), usage.free))

    def execute(self):
        if not REVISION.fullmatch(self.revision) or not IMAGE_ID.fullmatch(self.expected_image):
            raise RetentionError("invalid successful deployment identity")
        current = self.inspect_container("hsmibot-frontend")
        current_image = current.get("Image")
        if (current.get("Name") != "/hsmibot-frontend" or not current.get("State", {}).get("Running") or
                current_image != self.expected_image):
            raise RetentionError("current frontend identity not verified")
        image = self.inspect_image(current_image)
        labels = (image.get("Config") or {}).get("Labels") or {}
        if labels.get("com.hsmibot.frontend") != "true" or labels.get("org.opencontainers.image.revision") != self.revision:
            raise RetentionError("current frontend ownership labels not verified")

        previous, reason = self.prior_previous()
        self.save(current_image, previous)
        owned = self.owned_images()
        before = self.storage(owned)
        self.log("FE_CLEANUP_STORAGE before_bytes=%d" % before)
        self.log("FE_CLEANUP KEEP image=%s reason=current" % current_image)
        if previous:
            self.log("FE_CLEANUP KEEP image=%s reason=previous_successful" % previous)
        else:
            self.log("FE_CLEANUP=SKIPPED reason=%s; successful current metadata recorded" % reason)
            self.log("FE_CLEANUP_STORAGE after_bytes=%d reclaimed_bytes=0" % before)
            return self.advisory()

        keep = {current_image, previous}
        in_use = self.container_images()
        removed_tags = removed_images = 0
        for image_id in owned:
            if image_id in keep:
                continue
            inspected = self.inspect_image(image_id, allow_missing=True)
            if inspected is None:
                continue
            if image_id in in_use:
                self.log("FE_CLEANUP SKIP image=%s reason=used_by_container" % image_id)
                continue
            tags = inspected.get("RepoTags") or []
            rollback = [tag for tag in tags if ROLLBACK_TAG.fullmatch(tag)]
            unexpected = [tag for tag in tags if tag not in rollback]
            if unexpected:
                self.log("FE_CLEANUP SKIP image=%s reason=unexpected_tags" % image_id)
                continue
            for tag in rollback:
                self.docker("image", "rm", tag)
                removed_tags += 1
                self.log("FE_CLEANUP REMOVE tag=%s image=%s" % (tag, image_id))
            if self.inspect_image(image_id, allow_missing=True) is not None:
                self.docker("image", "rm", image_id)
                removed_images += 1
                self.log("FE_CLEANUP REMOVE image=%s reason=obsolete_success_history" % image_id)

        remaining = self.owned_images()
        after = self.storage(remaining)
        self.log("FE_CLEANUP_STORAGE after_bytes=%d reclaimed_bytes=%d" % (after, max(0, before - after)))
        self.log("FE_CLEANUP=PASS removed_tags=%d removed_images=%d" % (removed_tags, removed_images))
        return self.advisory()


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--state-dir", default="/var/lib/hsmibot-frontend-deploy")
    parser.add_argument("--revision", required=True)
    parser.add_argument("--current-image", required=True)
    parser.add_argument("--baseline-image", default="")
    parser.add_argument("--cache-max-age-hours", type=int, default=168)
    parser.add_argument("--cache-max-used-bytes", type=int, default=8 * 1024**3)
    parser.add_argument("--no-cache-retention", action="store_true")
    parser.add_argument("--buildkit-lock", default=BUILDKIT_LOCK_PATH,
                        help="host-wide lock shared with the Backend deployment")
    parser.add_argument("--buildkit-lock-seconds", type=int, default=60)
    args = parser.parse_args(argv)
    try:
        return Retention(args.state_dir, args.revision, args.current_image, args.baseline_image,
                         cache_max_age_hours=args.cache_max_age_hours,
                         cache_max_used_bytes=args.cache_max_used_bytes,
                         cache_enabled=not args.no_cache_retention,
                         cache_lock_path=args.buildkit_lock,
                         cache_lock_seconds=args.buildkit_lock_seconds).execute()
    except RetentionError as exc:
        print("FE_CLEANUP_WARNING reason=%s; deployment remains successful" % exc, flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main())
