/**
 * Share links: the whole play travels inside the link, compressed, so
 * sharing needs no server and stores nothing. A link looks like
 *   https://…/ultimate_playbook/#play=<code>
 * Playbook plays (the ones built into the app) get a short link instead:
 *   https://…/ultimate_playbook/#playbook=<slug>
 * Either can end in `&view=3d` to open in the 3D view, or `&draw=<code>` to open with a
 * drawing on the play (drawing.ts).
 */
import type { Play } from './types';
import { readPlay } from './sanitize';
import { readDrawing, type Mark } from './drawing';
import { newId } from './edit';

/** The public app. */
export const LIVE_APP = 'https://willhea.github.io/ultimate_playbook/';

/** Links longer than this aren't plays; the limit also caps the work done on a bad link. */
const MAX_CODE = 60_000;
const MAX_JSON = 500_000;

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): Uint8Array {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) throw new Error('too big');
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Pack JSON into a link-safe code. */
async function pack(json: string): Promise<string> {
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return toBase64Url(await readAll(stream, Infinity));
}

/** Unpack a code from a link. What comes out isn't trusted yet. Throws if the code is broken. */
async function unpack(code: string): Promise<unknown> {
  if (!code || code.length > MAX_CODE) throw new Error('not a code');
  const stream = new Blob([fromBase64Url(code) as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(await readAll(stream, MAX_JSON)));
}

/** Pack a play into a link-safe code. Positions are rounded to the centimetre, which nobody can see. */
export const encodePlay = (play: Play): Promise<string> =>
  pack(JSON.stringify(play, (_key, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));

/** Unpack a play from a link. The play gets a fresh id, so opening a link never overwrites a saved play. */
export async function decodePlay(code: string): Promise<Play> {
  const broken = "That link doesn't contain a whole play. It may have been cut off when it was copied.";
  let parsed: unknown;
  try {
    parsed = await unpack(code);
  } catch {
    throw new Error(broken);
  }
  const play = readPlay(parsed);
  if (!play) throw new Error(broken);
  return { ...play, id: newId('play') };
}

/** Unpack the drawing on a play from a link. */
export async function decodeDrawing(code: string, play: Play): Promise<Mark[]> {
  const marks = await unpack(code).then(
    (raw) => readDrawing(raw, play),
    () => [],
  );
  if (marks.length === 0) throw new Error('The drawing in that link is missing or was cut off when it was copied. Here is the play without it.');
  return marks;
}

/** A short, readable name for a playbook play, used in its link. */
export function slugOf(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** What every link to a play can also ask for. */
interface Extras {
  in3d: boolean;
  /** The code of a drawing on the play. */
  draw?: string;
}

export type Route = { kind: 'none' } | ({ kind: 'shared'; code: string } & Extras) | ({ kind: 'playbook'; slug: string } & Extras);

/** What a page address asks for: a shared play, a playbook play, or nothing in particular. */
export function parseHash(hash: string): Route {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const extras: Extras = { in3d: params.get('view') === '3d' };
  const draw = params.get('draw');
  if (draw) extras.draw = draw;
  const code = params.get('play');
  if (code) return { kind: 'shared', code, ...extras };
  const slug = params.get('playbook');
  if (slug) return { kind: 'playbook', slug, ...extras };
  return { kind: 'none' };
}

/** The page address without any #… part. */
export function pageAddress(): string {
  return window.location.href.split('#')[0];
}

/** A link to `page` that carries a whole play, given its code from `encodePlay`. */
export function playLink(page: string, code: string): string {
  return `${page.split('#')[0]}#play=${code}`;
}

/** The link that opens a play: short for a playbook play, otherwise with the whole play inside. `in3d` opens it in the 3D view. */
export async function linkFor(play: Play, slug?: string, in3d = false): Promise<string> {
  const link = slug ? `${pageAddress()}#playbook=${slug}` : playLink(pageAddress(), await encodePlay(play));
  return in3d ? `${link}&view=3d` : link;
}

/** The link that opens a play with a drawing on it. Throws if it wouldn't open with every line. */
export async function drawingLink(page: string, play: Play, marks: Mark[], slug?: string): Promise<string> {
  const code = await pack(JSON.stringify(marks));
  const whole = slug ? '' : await encodePlay(play);
  // Open it as the other person will, since a link that's too long is refused.
  const opens = await Promise.all([decodeDrawing(code, play), slug ? null : decodePlay(whole)]).then(
    ([back]) => back.length === marks.length,
    () => marks.length === 0,
  );
  if (!opens) throw new Error('This is too long to send. Remove some lines, or shorten the notes.');
  return `${slug ? `${page}#playbook=${slug}` : playLink(page, whole)}&draw=${code}`;
}
