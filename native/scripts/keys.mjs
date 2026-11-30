// The signing keys for updates — made once, kept OUTSIDE the repository in
// %USERPROFILE%\.studiobindahh\keys (back this folder up: without it you can never
// update the installed apps again — Windows refuses unsigned updates and Android
// refuses an APK signed with another key).
//   updater.key / updater.key.pub  — signs Windows updates (Tauri updater)
//   android-release.jks            — signs the Android app
//   keys.json                      — their passwords
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KEYDIR = process.env.SB_KEYS || join(homedir(), '.studiobindahh', 'keys');
const nativeDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const pw = () => randomBytes(18).toString('base64url');

/** the keys (made on first use) → { dir, tauriKey, tauriPassword, tauriPub, jks, storePassword, alias } */
export function keys({ quiet = false } = {}) {
  mkdirSync(KEYDIR, { recursive: true });
  const jsonPath = join(KEYDIR, 'keys.json');
  const K = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) : {};
  let made = false;
  const tauriKey = join(KEYDIR, 'updater.key');
  if (!existsSync(tauriKey)) {
    K.tauriPassword = pw();
    const r = spawnSync('npx', ['tauri', 'signer', 'generate', '--ci', '-w', tauriKey, '-p', K.tauriPassword], { cwd: nativeDir, stdio: quiet ? 'ignore' : 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0 || !existsSync(tauriKey)) throw new Error('Could not make the Windows update key');
    made = true;
  }
  const jks = join(KEYDIR, 'android-release.jks');
  if (!existsSync(jks)) {
    K.storePassword = pw(); K.alias = 'studiobindahh';
    const keytool = findKeytool();
    const r = spawnSync(keytool, ['-genkeypair', '-v', '-keystore', jks, '-alias', K.alias, '-keyalg', 'RSA', '-keysize', '4096', '-validity', '36500',
      '-storepass', K.storePassword, '-keypass', K.storePassword, '-dname', 'CN=StudioBindahh, O=StudioBindahh'], { stdio: quiet ? 'ignore' : 'inherit' });
    if (r.status !== 0 || !existsSync(jks)) throw new Error('Could not make the Android signing key (is a JDK installed?)');
    made = true;
  }
  if (made) writeFileSync(jsonPath, JSON.stringify(K, null, 2));
  return { dir: KEYDIR, tauriKey, tauriPassword: K.tauriPassword, tauriPub: readFileSync(tauriKey + '.pub', 'utf8').trim(), jks, storePassword: K.storePassword, alias: K.alias, made };
}

function findKeytool() {
  const exe = process.platform === 'win32' ? 'keytool.exe' : 'keytool';
  for (const base of [process.env.JAVA_HOME, 'C:/Program Files/Android/Android Studio/jbr'].filter(Boolean)) {
    const p = join(base, 'bin', exe); if (existsSync(p)) return p;
  }
  return 'keytool';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const k = keys();
  console.log(`${k.made ? 'Made' : 'Found'} the signing keys in ${k.dir}\nBACK THIS FOLDER UP — without it the installed apps cannot be updated.`);
}
