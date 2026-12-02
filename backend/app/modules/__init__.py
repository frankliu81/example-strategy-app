"""Side-menu modules. Each is a package with `router.py` and `service.py` (module boundary)."""

import importlib
from types import ModuleType

MODULES = ("macro", "index", "sector", "stock")


def router_module(name: str) -> ModuleType:
    return importlib.import_module(f"app.modules.{name}.router")


def service_module(name: str) -> ModuleType:
    return importlib.import_module(f"app.modules.{name}.service")
