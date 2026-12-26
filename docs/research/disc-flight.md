# Disc flight and timing: what we assume, and how sure we are

Checked December 2026. The disc is a 175 g Discraft Ultra-Star. No wind, right-handed thrower.
**Measured** means someone timed or tracked real throws. **Simulated** means it comes from our flight
simulation. **Guess** means neither.

![Distance against time in the air for 252 real throws, with the app's speeds before decision 56](../images/throw-times.png)

## Each assumption

| What the app assumes | Where | Evidence | Verdict |
|---|---|---|---|
| A normal throw averages 13 yd/s (was 14) | `Pace::Normal`, `throws.rs` | Measured: the middle throw of 183 between 8 and 20 yd averaged about 13; half were between 12 and 14.5 | Holds, since decision 56 |
| A huck averages 13 yd/s | `Pace::Huck` | Measured: 8 throws of 32 to 46 yd ran from 9 to 16, middle 13.4 | Holds, on few throws |
| A floaty throw averages 9 yd/s | `Pace::Floaty` | Measured: the slow throws in the same data average 8 to 9 | Holds |
| A hard throw averages 17 yd/s (was 20) | `Pace::Hard` | Measured: the fastest of the 252 averaged 18. Full-effort throws leave the hand at about 22 yd/s and slow down from there | Holds, since decision 56. 20 was too fast |
| A play may have a throw averaging up to 30 yd/s | `THROW_SPEED`, `validate.rs` | Same as above | Far too loose |
| The disc slows all the way, losing about a quarter of its speed each second | `DRAG`, `flight.rs` | Simulated: about 17 to 12 yd/s over 17 yd, 24 to 12 over 40 yd | Plausible, not measured |
| Short throws are widest about halfway, long ones about 60% along | `TURN_SHORT`, `TURN_LONG` | Simulated. The coach agrees that hucks curve until the catch | Plausible, not measured |
| How far throws curve | `Shape::swing`, `throws.rs` | The coach's eye | Settled by the coach (decision 42) |
| How high a throw gets | `HANG_FOR_TOP`, `height` | Simulated | Not measured |
| A hammer is in the air 2.1 s over 27 yd, a scoober 1.7 s over 15 yd | `HAMMER`, `SCOOBER`, `flight.rs` | Simulated, beyond the angles anyone has published | A guess. We found no measurement |

When this was checked, two throws in the built-in plays were as fast as or faster than any of the real ones: the break-side cut from the
front (18.5 yd in 0.84 s, 22 yd/s) and the under in "clear, then the next cut" (17 yd in 0.94 s, 18 yd/s).
The chart shows the plays and the app's speeds as they were then. Pull requests 43 to 45 slow both to under 15 yd/s.

## Time in the air, from real throws

| Distance | Throws | Middle time | Middle speed |
|---|---|---|---|
| 8 to 12 yd | 114 | 0.8 s | 13 yd/s |
| 12 to 15 yd | 53 | 1.0 s | 13.7 yd/s |
| 14 to 20 yd | 30 | 1.3 s | 13 yd/s |
| 20 to 30 yd | 4 | 2.8 s | 9 yd/s (all floated) |
| 30 to 50 yd | 8 | 2.7 s | 13.4 yd/s |

## Sources, and what each can't tell us

- **UltimateTrack** (Iwashita, Ding and Fujii, 2025, [paper](https://arxiv.org/abs/2508.17611),
  [data](https://github.com/shunsuke-iwashita/VTCS)): one Japanese university team's scrimmages, filmed by
  drone at 15 frames a second, with the player holding the disc marked in every frame. We measured the
  252 completed throws ourselves; the paper gives no disc speeds. It doesn't name the disc, the
  wind or the type of throw. We counted each flight as one frame shorter than the gap between holders, since
  the release and the catch fall between frames. Without that, speeds come out about 1 yd/s lower.
- **[Throwing Techniques for Ultimate Frisbee](https://thesportjournal.org/article/throwing-techniques-for-ultimate-frisbee/)**
  (The Sport Journal): a 175 g Ultra-Star. 16 players' fastest throws left the hand at about 22 yd/s, backhand and flick
  alike, and elite backhands at 23. Thrown at a target 2 to 3 m away, so no times or distances.
- **[Hummel's thesis](https://morleyfielddgc.wordpress.com/wp-content/uploads/2009/04/hummelthesis.pdf)**: a 175 g
  Ultra-Star tracked over throws of about 20 yd, leaving at about 15 yd/s. Our simulation follows its method. Its
  long throws borrow lift and drag from another lab's wind tunnel (Potts and Crowther), and we couldn't
  confirm which disc that lab used.
- **[Schroeder's thesis](https://digitalcommons.csbsju.edu/cgi/viewcontent.cgi?article=1067&context=honors_theses)**:
  Ultra-Stars. A long backhand went 55 yd; two simulations gave 49 and 39, each with a margin of 11 to 16 yd.
- **Not used:** [UFATrack](https://github.com/open-starlab/UFATrack), a pro game. Its data
  moves the disc straight from thrower to receiver, with no time in the air, and
  [the UFA's 2025 disc isn't an Ultra-Star](https://ultiworld.com/2025/06/05/ufa-pro-frisbee-review/).

## What would settle the rest

A phone video of the coach's own players throwing an Ultra-Star between cones at known distances: a few flicks and
backhands at 15 and 25 yd, hucks at 40, hammers and scoobers. Counting frames gives the times. Filming from the side, square to
the throw with the cones in view, gives the heights too.
