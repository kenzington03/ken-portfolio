// Lists every file under public/assets into src/data/publicAssets.json, so the
// project viewers know which images exist without downloading guesses one at
// a time. Runs before every build (npm run build); run it by hand after
// adding or removing project files during development.
//
// Also writes src/data/assetSizes.json: the pixel size of every project image
// ({ "/assets/projects/...": [width, height] }), read from the file headers.
// With width and height on an <img> the browser keeps its place before it
// loads, so loading="lazy" can wait for the ones far down the page
// (src/utils/assetSize.js).
import { closeSync, openSync, readdirSync, readSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = 'public';
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else files.push(`/${relative(root, full).split(sep).join('/')}`);
  }
};
walk(join(root, 'assets'));
files.sort();
writeFileSync('src/data/publicAssets.json', `${JSON.stringify(files, null, 0)}\n`);

/** [width, height] of a PNG, JPEG or WebP, or null. */
function sizeOf(path) {
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(32);
    readSync(fd, head, 0, 32, 0);
    if (head.toString('latin1', 1, 4) === 'PNG') return [head.readUInt32BE(16), head.readUInt32BE(20)];
    if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') {
      const kind = head.toString('latin1', 12, 16);
      if (kind === 'VP8X') return [1 + head.readUIntLE(24, 3), 1 + head.readUIntLE(27, 3)];
      if (kind === 'VP8 ') return [head.readUInt16LE(26) & 0x3fff, head.readUInt16LE(28) & 0x3fff];
      if (kind === 'VP8L') {
        const b = head.readUInt32LE(21);
        return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)];
      }
      return null;
    }
    if (head[0] === 0xff && head[1] === 0xd8) {
      // JPEG: walk the segments to the frame header (SOF0..SOF15, not DHT/JPG/DAC).
      const seg = Buffer.alloc(9);
      let pos = 2;
      for (let i = 0; i < 500; i += 1) {
        if (readSync(fd, seg, 0, 9, pos) < 9 || seg[0] !== 0xff) return null;
        const marker = seg[1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return [seg.readUInt16BE(7), seg.readUInt16BE(5)];
        pos += 2 + seg.readUInt16BE(2);
      }
    }
    return null;
  } finally {
    closeSync(fd);
  }
}

const sizes = {};
for (const file of files) {
  if (!file.startsWith('/assets/projects/') || !/\.(png|jpe?g|webp)$/i.test(file)) continue;
  const size = sizeOf(join(root, file));
  if (size && size[0] > 0 && size[1] > 0) sizes[file] = size;
}
writeFileSync('src/data/assetSizes.json', `${JSON.stringify(sizes, null, 0)}\n`);
console.log(`asset manifest: ${files.length} files, ${Object.keys(sizes).length} image sizes`);
