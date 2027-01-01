# Ultimate Playbook

The coach decides how the game should work. Flag conflicts with
[the coaching rules](docs/rules.md) or [settled decisions](docs/decisions/README.md).
Update the rules when decisions change.

Use the [glossary](docs/glossary.md) and [play guide](docs/play-authoring.md).
Use “open side” and “break side” to avoid ambiguity.

- Keep game logic in the Rust engine. The React app uses its results.
- Route shared, imported and saved plays through readPlay(). Keep the
  [engine model](engine/README.md) and TypeScript format compatible.
- Built-in plays must pass validation and applicable coaching checks.
  Look at the affected plays or drawings when changing how they appear.
- Keep private details out of this public repository. Don't copy code,
  text or images from other apps, including the older GPL UltimatePlayBook.
