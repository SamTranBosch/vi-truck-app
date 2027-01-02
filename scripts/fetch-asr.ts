/**
 * Downloads the Vietnamese speech model (tinyasr, Apache-2.0) into public/asr/, so the app can serve it from its own site.
 *   npm run asr:fetch
 * About 40 MB, so it is not in git. Versions are pinned and every file is checked against its SHA-256.
 * Without these files everything works except "Kiểm tra phát âm" in the parent area.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ASR_DIR } from '../src/lib/asr/files';

const CODE = 'https://raw.githubusercontent.com/dkaraush/tinyasr/82df8aaa266baacd80f54f80459028dd24e55b31/web';
const MODELS = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models';
// .bin and not .gz: some servers unpack .gz on the way, others do not
const FILES = [
  { name: 'tinyasr.wasm', url: `${CODE}/tinyasr.wasm`, sha256: 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7' },
  { name: 'vi.tzf.bin', url: `${MODELS}/vi.tzf.gz`, sha256: '57435cb0ccc03aabd571b15fe550dcb5474f7abc75d4e7f541aaa7d5cf6d25fe' },
  { name: 'vad.bin', url: `${MODELS}/silero_vad.onnx.gz`, sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13' },
];

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

async function main() {
  const dir = join(process.cwd(), 'public', ASR_DIR);
  await mkdir(dir, { recursive: true });
  for (const f of FILES) {
    const path = join(dir, f.name);
    const have = await readFile(path).catch(() => null);
    if (have && sha256(have) === f.sha256) {
      console.log(`${f.name}: already there`);
      continue;
    }
    await rm(path, { force: true }); // a wrong file must not be shipped when the download fails
    const res = await fetch(f.url);
    if (!res.ok) throw new Error(`${f.name}: HTTP ${res.status}`);
    const data = new Uint8Array(await res.arrayBuffer());
    if (sha256(data) !== f.sha256) throw new Error(`${f.name}: the download does not match its checksum`);
    await writeFile(path, data);
    console.log(`${f.name}: ${(data.length / 1e6).toFixed(1)} MB`);
  }
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
