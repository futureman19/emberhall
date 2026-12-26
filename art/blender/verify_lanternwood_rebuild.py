"""Prove a default clean-room rebuild preserves committed tree GLB bytes.

Run with system Python from any working directory:
    python art/blender/verify_lanternwood_rebuild.py

Only build_lanternwood.py is copied into the temporary repository layout. Blender
runs without LANTERNWOOD_HALL_ONLY, so every asset is regenerated outside the
repository. BLENDER_EXE optionally overrides the verified default executable.
"""

import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[2]
GENERATOR = ROOT / "art/blender/build_lanternwood.py"
DEFAULT_BLENDER = "C:/Users/futur/AppData/Local/Programs/Blender-5.2.1/blender.exe"
TREE_NAMES = ("tree-0", "tree-1")


def committed_sha256(name: str) -> str:
    relative_path = f"public/art/lanternwood/{name}.glb"
    result = subprocess.run(
        ["git", "show", f"HEAD:{relative_path}"],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )
    return hashlib.sha256(result.stdout).hexdigest()


def main() -> int:
    blender = os.environ.get("BLENDER_EXE", DEFAULT_BLENDER)
    expected = {name: committed_sha256(name) for name in TREE_NAMES}

    with tempfile.TemporaryDirectory(prefix="lanternwood-default-rebuild-") as directory:
        clean_root = Path(directory)
        clean_generator = clean_root / "art/blender/build_lanternwood.py"
        clean_generator.parent.mkdir(parents=True)
        shutil.copy2(GENERATOR, clean_generator)

        environment = os.environ.copy()
        environment.pop("LANTERNWOOD_HALL_ONLY", None)
        result = subprocess.run(
            [
                blender,
                "--background",
                "--factory-startup",
                "--python-exit-code",
                "1",
                "--python",
                str(clean_generator),
            ],
            cwd=clean_root,
            env=environment,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if result.returncode != 0:
            print(result.stdout, end="")
            print(result.stderr, end="")
            print(f"TREE_REBUILD_VERIFY Blender exited {result.returncode}")
            return result.returncode or 1

        mismatches = []
        actual = {}
        for name in TREE_NAMES:
            generated = clean_root / f"public/art/lanternwood/{name}.glb"
            if not generated.is_file():
                mismatches.append(f"{name}: missing regenerated GLB")
                print(f"TREE_REBUILD_HASH {name} regenerated=MISSING committed={expected[name]}")
                continue
            actual[name] = hashlib.sha256(generated.read_bytes()).hexdigest()
            print(
                f"TREE_REBUILD_HASH {name} regenerated={actual[name]} "
                f"committed={expected[name]}"
            )
            if actual[name] != expected[name]:
                mismatches.append(name)

    summary = {"status": "FAIL" if mismatches else "PASS", "regenerated": actual, "committed": expected}
    if mismatches:
        summary["mismatches"] = mismatches
    print("TREE_REBUILD_VERIFY " + json.dumps(summary, sort_keys=True))
    return 1 if mismatches else 0


if __name__ == "__main__":
    raise SystemExit(main())
