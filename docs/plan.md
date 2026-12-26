# Plan

What we're doing now. The work itself is in [GitHub issues](https://github.com/willhea/ultimate_playbook/issues),
grouped into epics. Keep this page short: the focus and where to look, nothing that an issue already says.

## Focus

**The vertical stack, and how plays get made** (decision 23). The horizontal stack isn't ready to start.

| Epic | What it's for |
|---|---|
| [Vertical stack plays](https://github.com/willhea/ultimate_playbook/issues/53) | Built-in plays that look like real ultimate |
| [How plays get made](https://github.com/willhea/ultimate_playbook/issues/66) | From a formation to a finished play, for offense and defense, and plays that show what not to do |
| [Realistic defenders and throws](https://github.com/willhea/ultimate_playbook/issues/58) | Less to place by hand, and a disc that flies like a disc |
| [Watching and sharing](https://github.com/willhea/ultimate_playbook/issues/74) | Teammates on phones, and other people finding the app |
| [Horizontal stack plays](https://github.com/willhea/ultimate_playbook/issues/79) | Later |
| [Teaching videos](https://github.com/willhea/ultimate_playbook/issues/82) | Parked |

- **[Waiting on the coach](https://github.com/willhea/ultimate_playbook/issues?q=is%3Aopen+label%3A%22needs+decision%22+-label%3Alater):** open questions to answer.
- **[Ready to build](https://github.com/willhea/ultimate_playbook/issues?q=is%3Aopen+-label%3Aepic+-label%3Alater+-label%3A%22needs+decision%22):** everything else that isn't for later.

## How we work

1. **Something to build, fix or decide is an issue,** under its epic. It says what's wrong or wanted in
   the coach's words, and what "done" looks like. Issues are public, so no private details.
2. **Labels:** `epic`, `needs decision` (waiting on the coach) and `later` (recorded, not being worked on).
3. **A pull request says which issue it finishes** ("Closes #75"), so merging it closes the issue.
4. **When the coach decides something,** the same pull request adds a file to [`decisions/`](decisions/README.md),
   and updates [`rules.md`](rules.md) if it changes how plays should look.
5. Decision numbers never get a `#`. `#75` is an issue; "decision 64" is a file.

## Where things are

| | |
|---|---|
| [`rules.md`](rules.md) | The coach's rules in force today |
| [`decisions/`](decisions/README.md) | Every decision, with its reasons |
| [`glossary.md`](glossary.md) | The ultimate words we use |
| [`play-authoring.md`](play-authoring.md) | How to write a play |
| [`how-it-works.md`](how-it-works.md) | How the app does what it does, and the gotchas we've hit |
| [`strategy.md`](strategy.md) | The November 2026 strategy session and the first coaching vocabulary |
| [`01-app-spec.md`](01-app-spec.md) | The app's original spec, with features nobody has asked for yet |
| [`research/`](research/) | What we've read and measured |

The live app is https://willhea.github.io/ultimate_playbook/. Every merge into `main` publishes it.
