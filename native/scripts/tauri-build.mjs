// `tauri build`, working around the Windows NSIS download step: when Tauri's own unpack of
// NSIS fails (it renames nsis-3.13 → NSIS-3.13, which only differs in case), point it at an
// NSIS folder that is already in place (%LOCALAPPDATA%\tauri\NSIS) through NSIS_PATH.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
const env = { ...process.env };
const nsis = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'tauri', 'NSIS');
if (!env.NSIS_PATH && nsis && existsSync(join(nsis, 'makensis.exe'))) env.NSIS_PATH = nsis;
const r = spawnSync('npx', ['tauri', 'build', ...process.argv.slice(2)], { stdio: 'inherit', env, shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
