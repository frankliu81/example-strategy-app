# Modules

One folder per module (matching the side-menu modules, plus platform modules like the app shell). Copy [_template](_template/).

```
docs/modules/<module>/
  requirements/
    <module>.md        module requirements
    <feature>.md       optional, as the module grows
  decisions/
    <module>.md        dated decision entries (sparingly, when asked)
    <feature>.md       optional
  plan.md              optional implementation plan
```

Requirement (and decision) updates ship in the same PR as the code.

| Module | Status | Requirements |
|---|---|---|
| App shell (walking skeleton) | Done | [app-shell/requirements.md](app-shell/requirements/app-shell.md) · [plan](app-shell/plan.md) |
| MCP server | In progress | [mcp-server/requirements](mcp-server/requirements/mcp-server.md) · [decisions](mcp-server/decisions/mcp-server.md) |
