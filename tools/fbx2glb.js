// Usage: node tools/fbx2glb.js <id> <dir-with-fbx-and-png>
// Expects <id>_idle.fbx, <id>_walk.fbx, <id>_talk.fbx (talk optional) and one .png texture.
// Writes models/<id>.glb. Needs Playwright (preinstalled in the cloud container).
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const [id, dir] = process.argv.slice(2);
const root = path.resolve(__dirname, '..');
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u.startsWith('/in/') ? path.join(path.resolve(dir), u.slice(4)) : path.join(root, u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); }
    r.writeHead(200, {'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); r.end(d); });
}).listen(0, async () => {
  const port = srv.address().port, b = await chromium.launch(), pg = await b.newPage();
  pg.on('console', m => console.log('page:', m.text()));
  await pg.goto(`http://localhost:${port}/tools/fbx2glb.html`);
  await pg.waitForFunction('window.ready');
  const files = fs.readdirSync(dir), png = files.find(f => /\.png$/i.test(f));
  const anims = {};
  for (const [n, s] of [['Idle', 'idle'], ['Walking', 'walk'], ['Talking', 'talk'], ['Sitting', 'sit']]) if (files.includes(`${id}_${s}.fbx`)) anims[n] = `/in/${id}_${s}.fbx`;
  if (!anims.Idle) anims.Idle = Object.values(anims)[0];
  const res = await pg.evaluate(f => window.convert(f), {base: anims.Idle, anims, texture: png ? '/in/' + png : null, maxTex: 2048});
  fs.writeFileSync(path.join(root, 'models', id + '.glb'), Buffer.from(res.bytes));
  console.log(JSON.stringify(res.info), (res.bytes.length / 1e6).toFixed(2) + ' MB');
  await b.close(); srv.close();
});
