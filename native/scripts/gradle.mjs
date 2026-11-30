// Runs the Android Gradle build (gradlew.bat on Windows, ./gradlew elsewhere) in native/android.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'android'), win = process.platform === 'win32';
const r = win ? spawnSync('cmd.exe', ['/d', '/s', '/c', `""${join(dir, 'gradlew.bat')}" ${process.argv.slice(2).join(' ')}"`], { cwd: dir, stdio: 'inherit', windowsVerbatimArguments: true })
  : spawnSync('./gradlew', process.argv.slice(2), { cwd: dir, stdio: 'inherit' });
process.exit(r.status ?? 1);
