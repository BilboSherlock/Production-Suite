// One command to ship an update to the installed apps.
//
//   npm run release -- [patch|minor|major|1.2.3] [--notes "What changed"] [--publish]
//                      [--no-windows] [--no-android]
//
// 1. bumps the version (native/package.json, Tauri config, Cargo.toml)
// 2. builds and signs the Windows installer and the Android APK
//    (keys: %USERPROFILE%\.studiobindahh\keys — see keys.mjs)
// 3. writes native/release/v<version>/ with the files and the update info
//    (latest.json for Windows, android.json for Android)
// 4. with --publish: commits and pushes the version bump, then creates the GitHub
//    release v<version> with those files. Both apps check it and offer the update.
//    Without --publish nothing leaves this PC (a dry run you can test first).
import { spawnSync, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { keys } from './keys.mjs';

const N = join(dirname(fileURLToPath(import.meta.url)), '..'), ROOT = join(N, '..');
const win = process.platform === 'win32';
const args = process.argv.slice(2), flag = f => args.includes(f);
const opt = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const doWin = !flag('--no-windows'), doAndroid = !flag('--no-android'), publish = flag('--publish');
const step = t => console.log(`\n=== ${t}`);
const run = (cmd, a, o = {}) => { const r = spawnSync(cmd, a, { stdio: 'inherit', shell: win, cwd: N, ...o }); if (r.status !== 0) throw new Error(`${cmd} ${a.join(' ')} failed`); };
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();

/* ---------- 1. version ---------- */
const pkgPath = join(N, 'package.json'), pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const want = args.find(a => /^(patch|minor|major|\d+\.\d+\.\d+)$/.test(a)) || 'patch';
const [ma, mi, pa] = pkg.version.split('.').map(Number);
const version = /^\d/.test(want) ? want : want === 'major' ? `${ma + 1}.0.0` : want === 'minor' ? `${ma}.${mi + 1}.0` : `${ma}.${mi}.${pa + 1}`;
const notes = opt('--notes') || (opt('--notes-file') ? readFileSync(opt('--notes-file'), 'utf8') : `StudioBindahh ${version}`);
const tag = 'v' + version;
const remote = git('remote', 'get-url', 'origin').match(/github\.com[:/]([^/]+)\/(.+?)(\.git)?$/);
if (!remote) throw new Error('The origin remote is not a GitHub repository');
const [, OWNER, REPO] = remote, DL = `https://github.com/${OWNER}/${REPO}/releases/download/${tag}/`;

if (publish) {
  const dirty = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(l => l && !/PlannedFeatures\.md$/.test(l));
  if (dirty.length) throw new Error('Commit your changes first — a release is built from what is committed:\n' + dirty.join('\n'));
  if (git('tag', '--list', tag)) throw new Error(`${tag} already exists`);
}
step(`Version ${pkg.version} → ${version}`);
pkg.version = version; writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
const confPath = join(N, 'src-tauri', 'tauri.conf.json'), conf = JSON.parse(readFileSync(confPath, 'utf8'));
conf.version = version; writeFileSync(confPath, JSON.stringify(conf, null, 2) + '\n');
const cargoPath = join(N, 'src-tauri', 'Cargo.toml');
writeFileSync(cargoPath, readFileSync(cargoPath, 'utf8').replace(/^version = "[^"]+"/m, `version = "${version}"`));

/* ---------- 2. build ---------- */
const K = keys({ quiet: true });
const out = join(N, 'release', tag); rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
step('Copying the app'); run('node', ['scripts/build-web.mjs']);
const assets = [];
if (doWin) {
  step('Windows installer (signed for updates)');
  run('node', ['scripts/tauri-build.mjs'], { env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY: readFileSync(K.tauriKey, 'utf8'), TAURI_SIGNING_PRIVATE_KEY_PASSWORD: K.tauriPassword } });
  const exe = join(N, 'src-tauri', 'target', 'release', 'bundle', 'nsis', `StudioBindahh_${version}_x64-setup.exe`);
  if (!existsSync(exe) || !existsSync(exe + '.sig')) throw new Error('The Windows installer or its signature is missing: ' + exe);
  copyFileSync(exe, join(out, basename(exe))); assets.push(basename(exe));
  writeFileSync(join(out, 'latest.json'), JSON.stringify({ version, notes, pub_date: new Date().toISOString(),
    platforms: { 'windows-x86_64': { signature: readFileSync(exe + '.sig', 'utf8').trim(), url: DL + basename(exe) } } }, null, 2));
  assets.push('latest.json');
}
if (doAndroid) {
  step('Android APK (signed)');
  run('npx', ['cap', 'sync', 'android']);
  run('node', ['scripts/gradle.mjs', 'assembleRelease']);
  const apk = join(N, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  if (!existsSync(apk)) throw new Error('The signed APK is missing (is the key in ' + K.dir + '?): ' + apk);
  const name = `StudioBindahh-${version}.apk`; copyFileSync(apk, join(out, name)); assets.push(name);
  const [a, b, c] = version.split('.').map(Number);
  /* sha256 and size let the app check the download before Android's installer sees it (SBUpdatePlugin) */
  const bytes = readFileSync(join(out, name)), sha256 = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(out, 'android.json'), JSON.stringify({ version, versionCode: a * 10000 + b * 100 + c, notes, url: DL + name, sha256, size: bytes.length }, null, 2));
  assets.push('android.json');
}
step(`Built ${tag} in ${out}`); assets.forEach(a => console.log('  ' + a));

/* ---------- 3. publish ---------- */
if (!publish) {
  console.log(`\nNot published (dry run). Your version files now say ${version}:\n  to publish this build: npm run release -- ${version} --notes "…" --publish   (after reverting or committing the bump)\n  to undo the bump:     git checkout -- native/package.json native/src-tauri/tauri.conf.json native/src-tauri/Cargo.toml native/src-tauri/Cargo.lock`);
  process.exit(0);
}
step('Committing the version bump');
git('add', 'native/package.json', 'native/src-tauri/tauri.conf.json', 'native/src-tauri/Cargo.toml', ...(existsSync(join(N, 'src-tauri', 'Cargo.lock')) ? ['native/src-tauri/Cargo.lock'] : []));
if (git('diff', '--cached', '--name-only')) { git('commit', '-m', `Release ${tag}`); git('push'); }   // nothing to commit when re-releasing the current version
const sha = git('rev-parse', 'HEAD');

step('Creating the GitHub release');
const token = githubToken();
const gh = async (url, o = {}) => {
  const r = await fetch(url, { ...o, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'StudioBindahh-release', ...(o.headers || {}) } });
  if (!r.ok) throw new Error(`GitHub: ${r.status} ${await r.text()}`); return r.json();
};
const rel = await gh(`https://api.github.com/repos/${OWNER}/${REPO}/releases`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ tag_name: tag, target_commitish: sha, name: `StudioBindahh ${version}`, body: notes, make_latest: 'true' }) });
for (const a of assets) {
  const body = readFileSync(join(out, a));
  await gh(`https://uploads.github.com/repos/${OWNER}/${REPO}/releases/${rel.id}/assets?name=${encodeURIComponent(a)}`,
    { method: 'POST', headers: { 'Content-Type': a.endsWith('.json') ? 'application/json' : 'application/octet-stream', 'Content-Length': String(body.length) }, body });
  console.log('  uploaded ' + a);
}
console.log(`\nPublished ${rel.html_url}\nThe installed apps will offer ${version} the next time they check (on start-up, or Settings → Check for updates).`);

/** the GitHub token git already uses (Git Credential Manager), or GITHUB_TOKEN */
function githubToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  const r = spawnSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8', cwd: ROOT });
  const m = (r.stdout || '').match(/^password=(.+)$/m);
  if (!m) throw new Error('No GitHub sign-in found for git. Push once from this PC, or set GITHUB_TOKEN.');
  return m[1].trim();
}
