"""Which tests a change runs (scripts/test-changed.py): narrow only when it is surely safe."""

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "test-changed.py"
spec = spec_from_file_location("test_changed", SCRIPT)
assert spec and spec.loader
selector = module_from_spec(spec)
spec.loader.exec_module(selector)


def test_a_change_inside_a_module_runs_that_module_only():
    assert selector.sort_changes(
        [
            "backend/app/modules/stock/service.py",
            "frontend/modules/stock/src/StockPage.tsx",
            "frontend/packages/api-client/src/schema.ts",
            "docs/modules/stock/requirements/stock.md",
            "backend/tests/test_auth.py",
        ]
    ) == ({"stock"}, {"stock"}, {"tests/test_auth.py"})


@pytest.mark.parametrize(
    "path",
    [
        "backend/app/core/config.py",
        "backend/app/mcp/server.py",
        "backend/tests/conftest.py",
        "backend/uv.lock",
        "frontend/packages/ui/src/index.ts",
        "frontend/modules/stock/package.json",
        "infra/lib/api-stack.ts",
        "scripts/test-changed.py",
        "Makefile",
    ],
)
def test_anything_shared_runs_everything(path):
    assert selector.sort_changes(["backend/app/modules/stock/service.py", path]) is None


def test_tests_are_found_by_import_and_by_route():
    found = selector.backend_tests({"stock"})
    assert "tests/test_lambda_handler.py" in found  # calls /api/stock by name
    assert "tests/test_user_separation.py" in found  # guards every route
    assert "tests/test_config.py" not in found


def test_every_deploy_runs_the_smoke_tests_first():
    """A quick end-to-end set per deploy, not the full suite."""
    make = (SCRIPT.parents[1] / "Makefile").read_text()
    recipe = make.split("\ndeploy:", 1)[1].split("\n\n", 1)[0]
    assert recipe.index("$(MAKE) smoke") < recipe.index("pnpm -s build")
    listed = make.split("SMOKE_TESTS :=", 1)[1].split("test_,", 1)[1].split(")", 1)[0]
    for name in listed.replace("\\", " ").split():
        assert (SCRIPT.parents[1] / "backend" / "tests" / f"test_{name}").exists(), name
