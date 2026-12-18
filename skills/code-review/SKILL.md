---
name: code-review
description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (does the code follow this repo's documented coding standards?) and Spec (does the code match what the originating issue/spec asked for?). Runs the two reviews one after the other and reports them side by side. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to \"review since X\"."
---

Two-axis review of the changes since a fixed point the user supplies:

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating issue / spec?

Review one axis at a time and write each report before starting the next, so one axis's findings don't color the other; then aggregate.

Use `planning-with-files` to select or create this task's plan as `<PLAN_DIR>`; when another workflow invokes this skill, use that workflow's selected plan. Before reading Matt configuration, follow [shared configuration initialization](../setup-matt-pocock-skills/references/ensure-config.md). Read `.planning/domain.md`. Read `.planning/issue-tracker.md` when fetching issue references; a local tracker cannot resolve a remote-only issue reference, so report that limitation and use an available local or user-supplied spec.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

The diff is `git diff --merge-base <fixed-point>` plus the untracked files (`git ls-files --others --exclude-standard`). List the commits with `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here, before either review starts.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. `<PLAN_DIR>/spec.md` or a spec link recorded in the selected `task_plan.md`.
2. Issue references in the commit messages (`#123`, `Closes #45`, GitLab `!67`, etc.), fetched via `.planning/issue-tracker.md`.
3. A path the user passed as an argument.
4. An existing spec under the repo's previous conventions (`docs/`, `specs/`, or `.scratch/`) matching the branch name or feature.
5. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** review will skip and report "no spec available".

### 3. Identify the standards sources

Search the repo for every file that documents how code should be written. When `CODING_STANDARDS.md` or `CONTRIBUTING.md` exists, it must be on the list.

On top of whatever the repo documents, the Standards axis always carries two baselines that apply even when a repo documents nothing: the **smell baseline** (a fixed set of Fowler code smells, _Refactoring_, ch.3) and the **slop baseline** (code that reads machine-written beside its neighbours). Two rules bind both:

- **The repo overrides.** A documented repo standard always wins; where it endorses something a baseline would flag, suppress the finding.
- **Always a judgement call.** Each baseline item is a labelled heuristic ("possible Feature Envy", "possible slop: defensive noise"), never a hard violation. Like any standard here, skip anything tooling already enforces.

Each item reads *what it is* → *how to fix*.

#### Smell baseline

Match each smell against the diff:

- **Mysterious Name**: a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code**: the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession**: a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change**: one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

#### Slop baseline

Match each hunk against the file around it: its comment density, error handling, types, and helpers.

- **Narrating comments**: comments that restate the code, or carry more density or a different voice than the file's own. → delete them, or match the file's style.
- **Defensive noise**: null checks, try/catch, or fallbacks on a path the rest of the file treats as trusted. → delete them; let errors surface where the file's other paths let them.
- **Type escapes**: a cast or suppression (`as any`, `# type: ignore`, an unchecked cast) that exists only to silence the checker. → fix the type.
- **Deep nesting**: nested conditionals where the file uses early returns. → flatten with guard clauses.
- **Local mismatch**: naming, logging, error shapes, or a hand-rolled helper that differ from what the file already does. → use the file's existing pattern or helper.

### 4. Run both reviews

Run the Standards review first and write its report, then run the Spec review. Each report covers only its own axis.

**Standards review** works from:

- Both diff commands, their results including untracked file contents, and the commit list from step 1.
- The standards-source files you found in step 3, **plus both baselines from step 3**.
- The brief: "Report, per file/hunk where relevant, (a) every place the diff violates a documented standard: cite the standard (file + the rule); and (b) any smell or slop from the baselines: name it and quote the hunk. Distinguish hard violations from judgement calls: documented-standard breaches can be hard, but baseline items are always judgement calls, and a documented repo standard overrides the baselines. Skip anything tooling enforces. Under 400 words."

**Spec review** works from:

- The same changes and commit list from step 1.
- The spec from step 2.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Under 400 words."

If the spec is missing, skip the Spec review and note this in the final report.

### 5. Aggregate

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned. Do **not** merge or rerank findings, because the two axes are deliberately separate (see _Why two axes_).

Save the review as a page, `<PLAN_DIR>/code-review/<description>.html`, named in kebab case after what was reviewed, such as `login-flow`; when the name is taken, add `-2`, `-3`, and so on, so that no earlier review is overwritten. The page holds the fixed point and commit list at the top, then the two reports under the same `Standards` and `Spec` headings, unmerged and unreranked. Make it a single file with inline CSS and no external resources; show code, commands and file trees in monospace that scrolls sideways rather than wrapping; it works on desktop and mobile, in light and dark mode. Append the verdict and that path to `<PLAN_DIR>/findings.md`, record the review command and result in `<PLAN_DIR>/progress.md`, then open the page with `open` and give its absolute path.

End with a one-line summary: total findings per axis, and the worst issue _within each axis_ (if any). Don't pick a single winner across axes: that's the reranking the separation exists to prevent.

## Why two axes

A change can pass one axis and fail the other:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the project's conventions → **Spec pass, Standards fail.**

Reporting them separately stops one axis from masking the other.
