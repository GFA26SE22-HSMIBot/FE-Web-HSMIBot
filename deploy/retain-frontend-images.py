#!/usr/bin/env python3
"""Record a successful frontend deployment and retain only current + previous successful images.

Called by deploy-hsmibot-frontend while that script still owns its deployment flock. Docker volumes,
build cache and unrelated images are never addressed. A missing/invalid prior success record warms the
metadata with the new current image but deliberately skips deletion for this deployment.
"""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys


IMAGE_ID = re.compile(r"sha256:[0-9a-f]{64}")
REVISION = re.compile(r"[0-9a-f]{40}")
ROLLBACK_TAG = re.compile(r"hsmibot-frontend:rollback-[0-9a-f]{64}")


class RetentionError(Exception):
    pass


class Retention:
    def __init__(self, state_dir, revision, expected_image, baseline_image, run=subprocess.run, out=None):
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
            return 0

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
        return 0


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--state-dir", default="/var/lib/hsmibot-frontend-deploy")
    parser.add_argument("--revision", required=True)
    parser.add_argument("--current-image", required=True)
    parser.add_argument("--baseline-image", default="")
    args = parser.parse_args(argv)
    try:
        return Retention(args.state_dir, args.revision, args.current_image, args.baseline_image).execute()
    except RetentionError as exc:
        print("FE_CLEANUP_WARNING reason=%s; deployment remains successful" % exc, flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main())
