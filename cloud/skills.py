"""Verify the portable project skills. Only two pinned Markdown files need network access."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

CLOUD = Path(__file__).resolve().parent
ROOT = CLOUD.parent / ".agents" / "skills"
DIRECT = {"create-cog", "cloud-native-remote-sensing"}
UPSTREAM = "spatialthoughts/spatialthoughts-ai-skills"


def checksum(directory):
    digest = hashlib.sha256()
    for file in sorted(directory.rglob("*")):
        name = file.relative_to(directory)
        if file.is_symlink():
            raise ValueError(f"Unexpected symbolic link in {directory.name}")
        if "__pycache__" in name.parts or (
            directory.name == "impeccable" and name.parts[:2] == ("scripts", "bin")
        ):
            continue
        if file.is_file():
            digest.update(name.as_posix().encode() + b"\0" + hashlib.sha256(file.read_bytes()).digest())
    return digest.hexdigest()


def retrieve(directory, entry):
    name = directory.name
    revision = entry["ref"]
    if (name not in DIRECT or entry["repo"] != UPSTREAM or
            entry["path"] != f"skills/{name}" or not re.fullmatch("[a-f0-9]{40}", revision)):
        raise ValueError(f"Invalid download specification for {name}")
    url = f"https://raw.githubusercontent.com/{UPSTREAM}/{revision}/skills/{name}/SKILL.md"
    with urllib.request.urlopen(url, timeout=15) as response:
        data = response.read(128 * 1024)
    digest = hashlib.sha256(b"SKILL.md\0" + hashlib.sha256(data).digest()).hexdigest()
    if digest != entry["sha256"]:
        raise ValueError(f"Upstream checksum mismatch for {name}. No file written.")
    directory.mkdir(exist_ok=True)
    with (directory / "SKILL.md").open("xb") as output:
        output.write(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--restore", action="store_true", help="Fetch missing direct-source skills")
    mode.add_argument("--bundled", action="store_true", help="Check only files distributed with Git")
    args = parser.parse_args()
    lock = json.loads((CLOUD / "skills.lock.json").read_text(encoding="utf-8"))
    if ROOT.parent.is_symlink() or ROOT.is_symlink() or not ROOT.is_dir():
        raise ValueError("Expected a local .agents/skills directory")
    if {k for k, v in lock.items() if v.get("restore")} != DIRECT:
        raise ValueError("Unexpected set of direct-source skills")
    checked = 0
    for name, entry in sorted(lock.items(), key=lambda pair: pair[0] in DIRECT):
        if args.bundled and name in DIRECT:
            continue
        directory = ROOT / name
        if not re.fullmatch("[a-z0-9-]+", name) or directory.is_symlink():
            raise ValueError("Invalid skill directory")
        skill = directory / "SKILL.md"
        if args.restore and name in DIRECT and not skill.exists():
            retrieve(directory, entry)
        if not skill.is_file() or checksum(directory) != entry["sha256"]:
            raise ValueError(f"Missing or changed skill {name}. Check the checkout and source revision.")
        checked += 1
    print(f"Verified {checked} project skills against cloud/skills.lock.json")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, urllib.error.URLError) as error:
        sys.exit(f"Skills verification failed: {error}")
