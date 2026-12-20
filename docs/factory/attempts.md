# Attempts

What the factory (or the owner) tried, whether it worked, and why. Read before starting a task in the same area; append after every task, including failures and abandoned ideas. Newest first.

Entry format:

```
## [date] [task id or short name]
- **Tried:** what was done (approach, files)
- **Result:** worked | partly | failed | abandoned (PR link if any)
- **Why:** the reason it worked or didn't; what to do differently next time
- **Usage:** percent of the 5-hour window used, if the owner gave a reading
```

## Full CI only on main
- **Tried:** cancelling a branch's superseded runs, then moving full CI to `main` and `workflow_dispatch`, with a local `scripts/pre-push` gate and `make install-hooks`.
- **Result:** worked; PRs keep only the privacy check.
- **Why:** free Actions minutes ran out with one full run per push to every PR. Cost: a break shows after the merge, not before; the local gate makes that rare. Lesson: measure which runs cost the minutes before picking a fix (cancelling alone was not the answer), and a flaky test now costs a blocked push, so stress the suite after fixing one.
