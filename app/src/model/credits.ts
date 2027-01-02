/**
 * What the credits page says. credits.test.ts holds these lists to the research docs, the
 * packages the app installs and the fonts index.html loads.
 */

export interface Source {
  title: string;
  url: string;
}

export interface SourceGroup {
  about: string;
  note?: string;
  sources: Source[];
}

/** The "Sources" sections of docs/research and docs/glossary.md. */
export const RESEARCH: SourceGroup[] = [
  {
    about: 'Vertical and horizontal stack',
    note: 'Read mostly as web search results (titles and summaries).',
    sources: [
      { title: 'Running The Vertical Stack Offense (CoachUp Nation)', url: 'https://www.coachup.com/nation/articles/running-the-stack-offense' },
      { title: 'New York Vertical Stack (Tiger Balm Film Room)', url: 'https://www.youtube.com/watch?v=QmZWv0bM9yM' },
      { title: 'New York Empire Vertical Stack (Cohen’s Cut)', url: 'https://www.youtube.com/watch?v=-Shh0MwXtqY' },
      { title: 'How to Play Vertical Stack (Eric Deng)', url: 'https://www.youtube.com/watch?v=BL2qPxuO7d4' },
      { title: 'Introduction to the Vertical Stack (Rowan McDonnell)', url: 'https://www.youtube.com/watch?v=Tg3F4Zp0K4I' },
      { title: 'Vertical Stack Revisited Part 1 (Ultimate Rob)', url: 'https://ultimaterob.com/2013/02/04/rethinking-the-vertical-stack-part-1/' },
      { title: 'Vertical Stack Revisited Part 2 (Ultimate Rob)', url: 'https://ultimaterob.com/2013/02/26/vertical-stack-revisited-part-2/' },
      { title: 'Vertical Stack with disc on trap sideline (Playspedia)', url: 'https://playspedia.com/play/1536' },
      { title: 'Vertical Stack Spacing Drill (Playspedia)', url: 'https://playspedia.com/play/3014' },
      { title: 'Tuesday Tips: The Vertical Stack for Beginners (Ultiworld)', url: 'https://ultiworld.com/2015/12/22/the-vertical-stack-its-goal-and-your-role/' },
      { title: 'Vertical Stack: How does it work? (Flik)', url: 'https://www.flikulti.com/theory/vertical-stack/how-does-it-work/' },
      { title: 'Offense (Vancouver Ultimate League)', url: 'https://www.vul.ca/content/players/offense' },
      { title: 'Theory: Horizontal Stack (Flik)', url: 'https://www.flikulti.com/theory/horizontal-stack/' },
      { title: 'Davide’s Doctrines: Horizontal Stack (Ultiworld)', url: 'https://ultiworld.com/feature/davides-doctrines-horizontal-stack/' },
      { title: 'Excelling In The Horizontal Stack (CoachUp Nation)', url: 'https://www.coachup.com/nation/?p=436' },
      { title: 'Horizontal (Ho) Stack (Playspedia)', url: 'https://playspedia.com/play/16663' },
      { title: 'Ultimate strategies (University of Georgia open textbook)', url: 'https://open.online.uga.edu/ultimate/chapter/strategies' },
      { title: 'Ultimate Frisbee 101 (Kansas City Ultimate)', url: 'https://www.kcultimate.com/ultimate-frisbee-101' },
    ],
  },
  {
    about: 'Disc flight and timing',
    sources: [
      { title: 'UltimateTrack: the paper (Iwashita, Ding and Fujii, 2025)', url: 'https://arxiv.org/abs/2508.17611' },
      { title: 'UltimateTrack: the data', url: 'https://github.com/shunsuke-iwashita/VTCS' },
      { title: 'Throwing Techniques for Ultimate Frisbee (The Sport Journal)', url: 'https://thesportjournal.org/article/throwing-techniques-for-ultimate-frisbee/' },
      { title: 'Hummel’s thesis', url: 'https://morleyfielddgc.wordpress.com/wp-content/uploads/2009/04/hummelthesis.pdf' },
      { title: 'Schroeder’s thesis', url: 'https://digitalcommons.csbsju.edu/cgi/viewcontent.cgi?article=1067&context=honors_theses' },
    ],
  },
  {
    about: 'Words, rules and defense',
    sources: [
      { title: 'Official Rules of Ultimate 2026–2027 (USA Ultimate)', url: 'https://usaultimate.org/wp-content/uploads/2025/12/2026-27-Official-Rules-of-Ultimate.pdf' },
      { title: 'Basic Skills, Strategy, and Drills (USA Ultimate)', url: 'https://usaultimate.org/wp-content/uploads/2020/11/USAU_SkillsDrills.pdf' },
      { title: 'Ultimate frisbee glossary (Ultiworld)', url: 'https://ultiworld.com/feature/ultimate-frisbee-glossary/' },
      { title: 'Ultimate frisbee terms (Flik)', url: 'https://www.flikulti.com/theory/ultimate-frisbee-terms-a-beginner-glossary/' },
      { title: 'Ultimate frisbee terms (UAP)', url: 'https://www.theuap.com/ultimate-frisbee-terms' },
      { title: 'Terms (Cleveland Disc Association)', url: 'https://clevelandultimate.com/about-ultimate/terms' },
      { title: 'The Huddle #25 (USA Ultimate)', url: 'https://archive.usaultimate.org/mobile/news.aspx?pg=365&ArticleId=1080' },
      { title: 'Building a Better Mark (UAP)', url: 'https://www.theuap.com/blog/building-a-better-mark' },
      { title: '9 Factors That Influence Downfield Positioning (Ultiworld)', url: 'https://ultiworld.com/2016/03/08/10-factors-that-should-influence-how-you-shade-downfield/' },
      { title: 'Basic zone positions', url: 'https://d36m266ykvepgv.cloudfront.net/uploads/media/whiejO39TC/o/zone-descriptions.pdf' },
    ],
  },
];

export interface Work {
  name: string;
  license: string;
  /** As the work's own license file has it; some have no such line. */
  copyright?: string;
  url: string;
}

/** What's in the built app. Tools that only build or test it aren't listed. */
export const LIBRARIES: Work[] = [
  { name: 'react', license: 'MIT', copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.', url: 'https://github.com/facebook/react' },
  { name: 'react-dom', license: 'MIT', copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.', url: 'https://github.com/facebook/react' },
  { name: 'scheduler', license: 'MIT', copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.', url: 'https://github.com/facebook/react' },
  { name: 'three', license: 'MIT', copyright: 'Copyright © 2010-2026 three.js authors', url: 'https://github.com/mrdoob/three.js' },
];

/** Rust code compiled into the play engine. */
export const ENGINE_LIBRARIES: Work[] = [
  { name: 'Rust standard library', license: 'MIT OR Apache-2.0', url: 'https://github.com/rust-lang/rust' },
  { name: 'serde', license: 'MIT OR Apache-2.0', url: 'https://github.com/serde-rs/serde' },
  { name: 'serde_core', license: 'MIT OR Apache-2.0', url: 'https://github.com/serde-rs/serde' },
  { name: 'serde_json', license: 'MIT OR Apache-2.0', url: 'https://github.com/serde-rs/json' },
  { name: 'itoa', license: 'MIT OR Apache-2.0', url: 'https://github.com/dtolnay/itoa' },
  { name: 'memchr', license: 'Unlicense OR MIT', copyright: 'Copyright (c) 2015 Andrew Gallant', url: 'https://github.com/BurntSushi/memchr' },
  { name: 'zmij', license: 'MIT', url: 'https://github.com/dtolnay/zmij' },
];

const OFL = 'SIL Open Font License 1.1';
const BARLOW = 'Copyright 2017 The Barlow Project Authors';

export const FONTS: Work[] = [
  { name: 'Barlow', license: OFL, copyright: BARLOW, url: 'https://github.com/google/fonts/blob/main/ofl/barlow/OFL.txt' },
  { name: 'Barlow Condensed', license: OFL, copyright: BARLOW, url: 'https://github.com/google/fonts/blob/main/ofl/barlowcondensed/OFL.txt' },
];

/** Shown once, under every copyright line: what MIT asks to go with a copy. Where a library offers a choice, we use MIT. */
export const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
