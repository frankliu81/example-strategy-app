# Performance: page load on a free setup

Patterns that took a real app's pages from 6–14 s to 1–3 s with no recurring cost. Figures are from that app.

## Measure first

- In the browser: the Performance API gives each request's start and end.
- On the server: Lambda's `REPORT` lines give duration and startup; `app/core/perf.py` logs one line per request with wall time, CPU time and the parts (`part("name")`).
- Wall time several times CPU time, at a small memory size, means the function is computing on a fraction of a CPU, not waiting.

## What is built in

| Pattern | Where | Effect there |
|---|---|---|
| 1769 MB (one full CPU) | `infra/lib/api-stack.ts` | Warm requests several times faster |
| Compiled bytecode in the package | `bundleWithUv` | Startup about 4.5 s to about 3 s |
| Server extras left out of the package | `NOT_ON_LAMBDA` | Smaller package |
| Show the last answer while asking again | `useApi(…, { keep: true })` | Switching back to a page is instant |

The last one keeps answers in memory only, per signed-in user. **Call `forgetApi()` after any write**, or a page can show what was there before it.

## For each new page

- Render each part when its own call returns; don't hold the page for the slowest one.
- Don't hold the first render on a call the page doesn't need.
- Read each item once per request, and fetch files in parallel.
- A stateless endpoint that holds a stream open (an MCP `GET`, say) ties up an instance until the timeout: refuse it.
