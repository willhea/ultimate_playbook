# Decision 70: Work in GitHub issues, decisions in files

- **Status:** Accepted. [Decision 73](0073-no-plan-file.md) removed the plan.
- **Date:** December 2026

## Question

Where do we keep track of requirements, work and decisions? The plan had grown to 366 lines that
mixed finished work, next steps and how things work, so it was hard to see what was still open.

## Decision

**"We should document decisions as ADRs and rules, but we should use issues to track work."**

- **Work is a GitHub issue:** anything to build, fix or decide. Big goals are epics, with their
  issues listed under them.
- **A decision is a file in this folder,** one each, with its reasons. (ADR stands for
  "architecture decision record"; ours cover coaching and product choices too.)
- **The coaching rules in force today** are in [`rules.md`](../rules.md).

## What follows

- A pull request names the issue it finishes ("Closes #75"), so merging it closes the issue.
- `#75` always means a GitHub issue or pull request. A decision is written "decision 64", never
  with a `#`. Before this, decisions were written `#64`, and older pull requests still say that.
- Decisions kept their numbers. 47, 48, 49 and 59 were never used.
- The plan is short: the focus, and links to the issues.
  [`how-it-works.md`](../how-it-works.md) keeps what the old plan said about how things are built.
