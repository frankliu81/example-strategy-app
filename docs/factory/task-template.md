# Task template (Definition of Done)

Copy into the task's spec section or the backlog row notes. A task without this is `needs-design`, not `ready`.

```
Task:        [one line]
Spec:        [module spec and AC ids]
Input:       [what exists before: data, endpoints, screens]
Output:      [what must exist after: behaviour, endpoint, screen]
Model:       [sonnet (default) | opus for the plan or review of hard work]
Tests:       [which tests prove each AC; money maths and security boundaries always]
UI check:    [screen to render and what to see, if any]
Out of scope: [what not to touch]
Stop when:   [ACs ticked, make lint and make test green, PR opened with the reviewer brief, pre-push gate green]
```

A task fits one PR (≤ ~1000 changed lines, generated files and lockfiles excluded; split above that). If it doesn't, split it before marking it `ready`.
