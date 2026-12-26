"""Build the optional Orbit MCP wheel offline with pip, setuptools and wheel.

    python tools/build_mcp.py --out-dir dist

Only the temporary package is rewritten. The web app and the source launcher
keep their existing layout, and building never needs an MCP installation.
"""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from browser_assets import browser_assets


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise RuntimeError(f"Source layout changed. Review the wheel adaptation for {old!r}.")
    return text.replace(old, new)


def stage(folder):
    shutil.copyfile(ROOT / "tools/mcp-pyproject.toml", folder / "pyproject.toml")
    for name in ("LICENSE", "requirements-mcp.txt"):
        shutil.copyfile(ROOT / name, folder / name)
    package = folder / "orbit_mcp"
    package.mkdir()
    for source in (ROOT / "orbit_mcp").glob("*.py"):
        text = source.read_text(encoding="utf-8")
        for module in ("collab", "portable"):
            text = text.replace(f"from {module} import ", f"from .{module} import ")
        if source.name == "native.py":
            # The JS worker still imports its modules from one level up.
            text = replace_once(text, "Path(__file__).resolve().parents[1]", "Path(__file__).resolve().parent")
            text = replace_once(text, "orbit_mcp/native.mjs", "engine/native.mjs")
        (package / source.name).write_text(text, encoding="utf-8")

    launcher = (ROOT / "orbit_mcp_server.py").read_text(encoding="utf-8")
    # -P prevents a client working directory from shadowing the installed package.
    launcher = replace_once(launcher, 'command = [str(Path(__file__).resolve()),',
                             'command = ["-P", "-m", "orbit_mcp",')
    (package / "__main__.py").write_text(launcher, encoding="utf-8")
    (package / "engine").mkdir()
    shutil.copyfile(ROOT / "orbit_mcp/native.mjs", package / "engine/native.mjs")

    # Stage only the service worker's allowlist and the extra inputs portable.py
    # needs. The story map is already under orbit_mcp in the source checkout.
    for name in (*browser_assets(), "offline.js", "browser_assets.py", "collab.py", "LICENSE",
                 "assets/orbit-connect.py", "assets/EXPORT-LICENSES.txt", "assets/media-LICENSE.txt"):
        target = package / name.removeprefix("orbit_mcp/")
        target.parent.mkdir(exist_ok=True)
        shutil.copyfile(ROOT / name, target)
    portable = (ROOT / "portable.py").read_text(encoding="utf-8")
    portable = replace_once(portable, "from browser_assets import ", "from .browser_assets import ")
    (package / "portable.py").write_text(portable, encoding="utf-8")

    # Exercise the staged package in isolation, without imports from the checkout.
    check = "import sys, runpy; sys.path.insert(0, '.'); runpy.run_module('orbit_mcp.portable', run_name='__main__')"
    subprocess.run([sys.executable, "-I", "-c", check, "check.html"], cwd=folder, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=Path, default=Path("dist"), help="Wheel output directory (default dist)")
    output = parser.parse_args().out_dir.resolve()
    with tempfile.TemporaryDirectory(prefix="orbit-wheel-") as work:
        folder = Path(work)
        stage(folder)
        subprocess.run([sys.executable, "-m", "pip", "wheel", "--no-build-isolation", "--no-deps",
                        "--no-index", "--no-cache-dir", "--wheel-dir", "result", "."],
                       cwd=folder, check=True)
        wheel, = (folder / "result").glob("orbitcanvas_mcp-*-py3-none-any.whl")
        output.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(wheel, output / wheel.name)
        print(output / wheel.name)


if __name__ == "__main__":
    main()
