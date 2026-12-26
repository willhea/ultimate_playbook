# Public, with no server and no accounts

The code and the plays are public. The app is a page on GitHub Pages, saved plays stay in the browser, and a share link
holds the whole play.

**Why:** anyone can make and watch plays without signing up, there's nothing to pay for or look after, and the plays
are for recreational leagues, so nothing needs hiding.

**The cost:** no syncing between devices, and a play has to stay small enough to fit in a link. Anything arriving in a
link could be crafted, so it goes through `readPlay()`.
