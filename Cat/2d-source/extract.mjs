// usage: node extract.mjs <video file> <outdir> [fps] [start] [end]
// Decodes a video in Chrome and writes every 1/fps-second frame as PNG (alpha kept for webm).
import { chromium } from '/Users/kennethanandan/Projects/career-ops/node_modules/playwright/index.mjs';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
const [file, out, fpsA = '15', sA = '0', eA = '999'] = process.argv.slice(2);
const fps = +fpsA; fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => {
  const f = path.resolve(file); const size = fs.statSync(f).size;
  const type = f.endsWith('.webm') ? 'video/webm' : 'video/mp4';
  const m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
  if (m) {
    const s = m[1] ? +m[1] : 0, e = m[2] ? +m[2] : size - 1;
    r.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${s}-${e}/${size}`, 'Content-Length': e - s + 1, 'Access-Control-Allow-Origin': '*' });
    fs.createReadStream(f, { start: s, end: e }).pipe(r);
  } else {
    r.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size, 'Access-Control-Allow-Origin': '*' });
    fs.createReadStream(f).pipe(r);
  }
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
await p.setContent('<video id=v muted playsinline crossorigin=anonymous></video><canvas id=c></canvas>');
const n = await p.evaluate(async ({ url, fps, s, e }) => {
  const v = document.getElementById('v'); v.src = url;
  await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('decode')); });
  const c = document.getElementById('c'); c.width = v.videoWidth; c.height = v.videoHeight;
  const g = c.getContext('2d'); window.__frames = [];
  const end = Math.min(e, v.duration - 0.02);
  for (let t = s; t <= end; t += 1 / fps) {
    await new Promise(r => { v.onseeked = r; v.currentTime = t; });
    g.clearRect(0, 0, c.width, c.height); g.drawImage(v, 0, 0);
    window.__frames.push(c.toDataURL('image/png'));
  }
  return window.__frames.length;
}, { url: `http://127.0.0.1:${port}/v`, fps, s: +sA, e: +eA });
for (let i = 0; i < n; i++) {
  const d = await p.evaluate(i => window.__frames[i], i);
  fs.writeFileSync(path.join(out, String(i).padStart(3, '0') + '.png'), Buffer.from(d.split(',')[1], 'base64'));
}
console.log(out, n, 'frames');
await b.close(); srv.close();
