---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
---

Implement the work described by the user in the spec or tickets.

Use `planning-with-files` to select or create this task's plan as `<PLAN_DIR>`; when another workflow invokes this skill, use that workflow's selected plan. Read its `spec.md` or `tickets/` first when present; record test commands, results, and the final commit in `<PLAN_DIR>/progress.md`.

If the user passes a ticket reference, fetch it and its linked spec from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Once done, commit your work to the current branch.

Then call the Skill tool with "code-review" to review all commits made in this session using the same `PLAN_ID` and `<PLAN_DIR>`. Commit any fixes on top.
