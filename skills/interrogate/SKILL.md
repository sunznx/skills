---
name: interrogate
description: "Use for \"interrogate\", \"adversarial review\", \"multi-model review\", \"challenge this\", \"stress test this code\", \"find blind spots\", or \"tear this apart\". Adversaries try to break a change or design, and only findings proven by a run survive."
---

# Interrogate

Adversaries try to break a change or a design. A finding survives only when a run proves it. Report the findings. Do not apply fixes.

## Frame

The scope is what the user names. Otherwise it is the branch diff from its merge base with the base branch, through the working tree. State the intent with the **in-your-own-words** skill, from the user's message, the commits, and the PR description. Ask the user when the intent is unclear.

## Fan out

Use the current client's subagent tools to run at least two independent reviewers in parallel. Use the models in the configured `interrogate reviewers` list when the client supports them. Fill unconfigured or unavailable seats with the session model. Give reviewers distinct failure hypotheses.

Prepare a separate Git worktree for each reviewer from the reviewed branch's HEAD. Copy the scoped uncommitted changes, including deletions and any untracked inputs in scope, into every worktree before dispatch. Give each reviewer its worktree path, the scope, the intent, and this brief:

> Break this change. Prove each finding with a run against the real code, such as a failing test, a repro script, or command output that shows the wrong behavior. For a design or plan, run a prototype or probe the current tree. Keep repros in your own worktree. Report each finding with a title, the exact command, the output it printed, and the output the intent requires. Leave out anything you did not run. That covers style, naming, structure, and risks that need a future change to matter. No findings is a valid result.

## Verify

Rerun each reported command yourself in the reviewer's worktree with the same scoped changes and repro inputs. Keep a finding when the output shows the failure and the failure breaks the intent. Drop the rest. Merge findings that share a root cause.

Report every distinct verified finding across the reviewers.

## Output

- **Intent**: the restatement.
- **Findings**: for each verified finding, the command, its output, how it breaks the intent, and the adversaries that found it. Say "no verified findings" when none survive.
- **Reviewers**: the models used and any missing reviewers. If the client cannot run two reviewers, state the coverage achieved.
- **Dropped**: for each adversary, the count of dropped findings and why.
