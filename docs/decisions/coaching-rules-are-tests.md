# Coaching rules are tests

A coaching rule the computer can check is a function in `engine/src/rules.rs`, and every built-in play has to pass it.
A new rule comes with the play that needs it: first the check fails on the play as it was, then the play is rebuilt.

**Why:** it keeps plays realistic without anyone remembering every rule, and it costs nothing to run.

**Where it stops:** the basics. Rules about what a player should decide in the moment would be building a game, which
drawing up plays doesn't need. How deep a huck lands or how much a throw bends is a choice for each play. Interceptions
aren't modelled; a throw too close to a defender is flagged instead.
