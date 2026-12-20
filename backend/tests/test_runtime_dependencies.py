"""Everything the app imports at runtime must be a non-dev dependency.

The Lambda bundle leaves dev dependencies out, so a missing one crashes the whole API at startup
(it did, once, for httpx).
"""

import ast
import subprocess
import sys
from importlib.metadata import packages_distributions
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"


def runtime_distributions() -> set[str]:
    out = subprocess.run(
        ["uv", "export", "--frozen", "--no-dev", "--no-hashes", "--no-emit-project", "--quiet"],
        cwd=APP.parent,
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    names = (line.split("==")[0].split("[")[0].strip() for line in out.splitlines())
    return {n.lower().replace("_", "-") for n in names if n and not n.startswith(("#", "-"))}


def imported_modules() -> dict[str, str]:
    """Top-level module -> one file in app/ that imports it."""
    found: dict[str, str] = {}
    for path in APP.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                names = [node.module]
            else:
                continue
            for name in names:
                found.setdefault(name.split(".")[0], str(path.relative_to(APP.parent)))
    return found


def test_every_runtime_import_is_a_non_dev_dependency():
    shipped = runtime_distributions()
    owners = packages_distributions()
    missing = {}
    for module, where in imported_modules().items():
        if module == "app" or module in sys.stdlib_module_names:
            continue
        dists = {d.lower().replace("_", "-") for d in owners.get(module, [])}
        if not dists & shipped:
            missing[module] = where
    assert not missing, f"imported by the app but not shipped to Lambda: {missing}"
