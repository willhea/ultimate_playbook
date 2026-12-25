// Builds the engine (../engine, written in Rust) and puts it where the app loads it from.
// Runs by itself before the app is started, built or tested. It takes a few seconds the
// first time and next to nothing when the engine hasn't changed.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENGINE = fileURLToPath(new URL('../../engine', import.meta.url));
const BUILT = `${ENGINE}/target/wasm32-unknown-unknown/release/ultimate_engine.wasm`;
const PLACE = fileURLToPath(new URL('../src/engine/built.js', import.meta.url));

// CI builds the engine once, in its own job, and hands it to the others.
if (process.env.ENGINE_READY && existsSync(PLACE)) process.exit(0);

const build = spawnSync('cargo', ['build', '--release', '--quiet', '--target', 'wasm32-unknown-unknown'], { cwd: ENGINE, stdio: 'inherit' });
if (build.error) {
  console.error('The play engine is written in Rust, and Rust is missing. Install it from https://rustup.rs, then try again.');
  process.exit(1);
}
if (build.status !== 0) process.exit(build.status ?? 1);

// As text in a module, so it's part of the page's own code: the app still works as a single
// file, nothing waits for a download, and tests can load it without a bundler.
const module = `export default '${readFileSync(BUILT).toString('base64')}';\n`;
if (!existsSync(PLACE) || readFileSync(PLACE, 'utf8') !== module) writeFileSync(PLACE, module);
