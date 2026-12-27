// builds the signed installer and the file that tells installed copies about it
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { version } from './package.json';

const key = process.env.TAURI_SIGNING_PRIVATE_KEY ?? join(homedir(), '.tauri', 'noted.key');
const build = Bun.spawnSync(['bun', 'run', 'tauri', 'build', '--config', 'src-tauri/release.conf.json'], {
  env: { TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '', ...process.env, TAURI_SIGNING_PRIVATE_KEY: key },
  stdio: ['ignore', 'inherit', 'inherit'],
});
if (!build.success) process.exit(1);

const folder = 'src-tauri/target/release/bundle/nsis';
const installer = `Noted_${version}_x64-setup.exe`;
writeFileSync(
  join(folder, 'latest.json'),
  JSON.stringify(
    {
      version,
      pub_date: new Date().toISOString(),
      platforms: {
        'windows-x86_64': {
          signature: readFileSync(join(folder, `${installer}.sig`), 'utf8'),
          url: `https://github.com/slfty/noted/releases/download/v${version}/${installer}`,
        },
      },
    },
    null,
    2,
  ),
);
console.log(`Upload ${installer} and latest.json from ${folder} to the release v${version}.`);
