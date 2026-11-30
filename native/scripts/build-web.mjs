// Copies the app (one folder up) into native/www for Tauri and Capacitor.
// Only what the app needs at run time: no tests, server, notes or personal files.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '..', '..'), out = join(here, '..', 'www');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons', 'vendor', 'lib', 'fonts'])
  if (existsSync(join(app, f))) cpSync(join(app, f), join(out, f), { recursive: true });
console.log('App copied to', out);
