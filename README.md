# Ultimate Playbook

Tools and a video series for teaching ultimate frisbee visually.

> **Status: first Ultimate Playbook prototype built** ([`app/`](app/)).
> Decisions so far are in [`docs/decisions/`](docs/decisions/README.md), and the coach's rules in
> [`docs/rules.md`](docs/rules.md). Anything still marked **[ASSUMPTION]** is a guess to confirm or change.
>
> **Live:** https://willhea.github.io/ultimate_playbook/ (published on every merge into `main`).
> **Next up:** see [`docs/plan.md`](docs/plan.md) and the [issues](https://github.com/willhea/ultimate_playbook/issues).

## The three workstreams

| # | Workstream | What it is | Spec | Status |
|---|------------|------------|------|--------|
| 1 | **Ultimate Playbook** (the tool) | A web app, laptop-first (iPad later), for drawing ultimate plays from overhead (X's and O's style) and animating players and the disc. | [`docs/01-app-spec.md`](docs/01-app-spec.md) | **Current focus** |
| 2 | **Strategy video series** | Instructional videos made by recording the Ultimate Playbook, with a voiceover. | [`docs/02-video-series-spec.md`](docs/02-video-series-spec.md) | Parked until the tool MVP |
| 3 | **3D technique videos** | Separate from the tool: 3D human-like figures showing body mechanics such as marking, footwork, and reading a defender's hips. | [`docs/03-3d-technique-videos-spec.md`](docs/03-3d-technique-videos-spec.md) | Not started |

How they fit together:

```
 Ultimate Playbook ──(screen record / export)──► Strategy videos ◄── voiceover
                                                  ▲
 3D technique clips ──(rendered video)────────────┘  (some episodes mix both)
```

Workstreams 1 and 2 depend on each other: the tool exists to make the videos,
so the video needs decide what the tool must do. Workstream 3 is separate and
can start whenever you want.

## Glossary (for non-developers)

Ultimate terms (force, mark, open and break side, cuts, throws) are in [`docs/glossary.md`](docs/glossary.md). This list is the software terms.

- **MVP (minimum viable product):** the smallest version that is actually useful. You build it first and learn from it.
- **Web app / PWA:** a website that works like an app. A *Progressive Web App* can be added to the iPad home screen and can work offline. You don't need the App Store.
- **Keyframe:** a saved snapshot of where everything is at one moment. Animation fills in the motion between keyframes.
- **Interpolation:** calculating the in-between positions from one keyframe to the next.
- **Step / beat:** this project's word for one keyframe of a play, e.g. "Step 3: the under-cut and the throw to it."
- **SVG / Canvas:** two ways a browser can draw graphics. SVG stays sharp at any zoom level and is easy to make touchable.
- **Rigged character:** a 3D model with a skeleton, so it can be posed and animated.
- **Motion capture (mocap):** recording a real person's movement and applying it to a 3D character. You can now do this from ordinary phone video.
- **Render:** turning a 3D scene into video frames.

## License

[MIT](LICENSE): anyone may use, copy, change and share the code and the plays, as long as they keep the copyright notice.
