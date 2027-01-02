import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENGINE_LIBRARIES, FONTS, LIBRARIES, MIT_TEXT, RESEARCH } from './credits';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** The links under a doc's "Sources" heading, leaving out what it says it didn't use. */
function sourcesOf(path: string): string[] {
  const section = read(path).split(/^## Sources.*$/m)[1].split(/^## |^- \*\*Not used/m)[0];
  return [...section.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]);
}

describe('credits', () => {
  it('lists the research docs’ sources and no others', () => {
    const inDocs = ['research/stacks.md', 'research/disc-flight.md', 'glossary.md'].flatMap((f) => sourcesOf(`../../../docs/${f}`));
    const listed = RESEARCH.flatMap((g) => g.sources.map((s) => s.url));
    expect(listed.sort()).toEqual(inDocs.sort());
  });

  it('lists every library the app depends on, with the license its package states', () => {
    const { dependencies } = JSON.parse(read('../../package.json')) as { dependencies: Record<string, string> };
    expect(LIBRARIES.map((l) => l.name)).toEqual(expect.arrayContaining(Object.keys(dependencies)));
    for (const { name, license } of LIBRARIES) {
      expect(JSON.parse(read(`../../node_modules/${name}/package.json`)).license, name).toBe(license);
    }
  });

  it('shows the license text and copyright line each library ships with', () => {
    const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
    for (const { name, copyright } of LIBRARIES) {
      const shipped = flat(read(`../../node_modules/${name}/LICENSE`));
      expect(shipped, name).toContain(flat(MIT_TEXT));
      expect(shipped, name).toContain(copyright);
    }
  });

  it('lists every library the engine depends on', () => {
    const section = read('../../../engine/Cargo.toml').split('[dependencies]')[1].split(/^\[/m)[0];
    const names = [...section.matchAll(/^([\w-]+) =/gm)].map((m) => m[1]);
    expect(ENGINE_LIBRARIES.map((l) => l.name)).toEqual(expect.arrayContaining(names));
  });

  it('lists the fonts the page loads', () => {
    const loaded = [...read('../../index.html').matchAll(/family=([^:&"]+)/g)].map((m) => m[1].replace(/\+/g, ' '));
    expect(FONTS.map((f) => f.name).sort()).toEqual(loaded.sort());
  });
});
