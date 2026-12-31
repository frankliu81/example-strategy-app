"""Run only the tests a change can break (`make test-changed`, and the pre-push hook).

A change kept inside modules' own folders and test files runs those modules' tests. Anything else
(core, shared packages, lockfiles, scripts, infra) runs the whole suite: when in
doubt, everything. Lint and type checks are not narrowed (`make lint`).
"""

import ast
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Tests that walk every route or guard the whole app: run with any backend module.
ALWAYS = (
    "test_api.py",
    "test_auth.py",
    "test_user_separation.py",
)
# Generated from the backend; the type check covers them.
GENERATED = (
    "frontend/packages/api-client/openapi.json",
    "frontend/packages/api-client/src/schema.ts",
)


def sort_changes(paths: list[str]) -> tuple[set[str], set[str], set[str]] | None:
    """(backend modules, frontend modules, test files) touched, or None for the whole suite."""
    backend: set[str] = set()
    frontend: set[str] = set()
    tests: set[str] = set()
    for path in paths:
        if path.startswith("docs/") or re.fullmatch(r"[^/]+\.md", path) or path in GENERATED:
            continue
        if m := re.match(r"backend/app/modules/(\w+)/", path):
            backend.add(m[1])
        elif m := re.match(r"frontend/modules/([\w-]+)/(src|mocks|explainers)/", path):
            frontend.add(m[1])
        elif re.fullmatch(r"backend/tests/test_\w+\.py", path):
            tests.add(path.removeprefix("backend/"))
        else:
            return None
    return backend, frontend, tests


def _sources(backend: Path) -> dict[str, Path]:
    found = {}
    for path in [*backend.glob("app/**/*.py"), *backend.glob("tests/**/*.py")]:
        parts = path.relative_to(backend).with_suffix("").parts
        found[".".join(parts[:-1] if parts[-1] == "__init__" else parts)] = path
    return found


def _imports(path: Path, known: dict[str, Path]) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            names |= {a.name for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            names |= {node.module, *(f"{node.module}.{a.name}" for a in node.names)}
    return names & known.keys()


def backend_tests(modules: set[str], backend: Path = ROOT / "backend") -> list[str]:
    """The test files that import a changed module, however indirectly, or call its routes."""
    sources = _sources(backend)
    # app.main imports every module; a test that uses it is chosen by the routes it names.
    graph = {
        name: set() if name == "app.main" else _imports(path, sources)
        for name, path in sources.items()
    }
    marks = {f"app.modules.{m}" for m in modules}
    for m in modules:
        router = backend / "app/modules" / m / "router.py"
        prefixes = (
            re.findall(r'prefix="(/api/[\w-]+)', router.read_text()) if router.exists() else []
        )
        marks |= set(prefixes)
    chosen = []
    for name, path in sources.items():
        if not name.startswith("tests.test_"):
            continue
        seen, todo = {name}, [name]
        while todo:
            for dep in graph[todo.pop()] - seen:
                seen.add(dep)
                todo.append(dep)
        # Routes are also called by name, by a test or by code it runs (the MCP tools).
        text = "".join(sources[s].read_text() for s in seen)
        if (
            path.name in ALWAYS
            or any(s == mark or s.startswith(f"{mark}.") for s in seen for mark in marks)
            or any(re.search(rf"{re.escape(mark)}(?![\w-])", text) for mark in marks)
        ):
            chosen.append(path.relative_to(backend).as_posix())
    return sorted(chosen)


def _run(folder: str, *command: str) -> None:
    print(f"$ (cd {folder} && {' '.join(command)})", flush=True)
    if code := subprocess.run(command, cwd=ROOT / folder).returncode:
        sys.exit(code)


def _git(*args: str) -> list[str]:
    run = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True)
    return run.stdout.splitlines()


def main() -> None:
    # Committed or not, against where this branch left main; and new files not yet added.
    changed = [
        *_git("diff", "--name-only", "--no-renames", "--merge-base", "origin/main"),
        *_git("ls-files", "--others", "--exclude-standard"),
    ]
    found = sort_changes(changed)
    if found is None:
        print("A shared file changed: running every test.", flush=True)
        _run(".", "make", "test")
        return
    backend, frontend, tests = found
    files = sorted(
        {t for t in tests if (ROOT / "backend" / t).exists()}
        | set(backend_tests(backend) if backend else [])
    )
    if files:
        _run("backend", "uv", "run", "pytest", "-q", *files)
    if frontend:
        _run(
            "frontend",
            "pnpm",
            "exec",
            "vitest",
            "run",
            *(f"modules/{m}/" for m in sorted(frontend)),
        )
    if not files and not frontend:
        print("Nothing to test.")


if __name__ == "__main__":
    main()
