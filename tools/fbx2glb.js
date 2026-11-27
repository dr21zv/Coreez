// Usage: node tools/fbx2glb.js <id> <dir-with-fbx-and-png>
// Expects <id>_<animation>.fbx files (e.g. zaven_idle.fbx, zaven_walk.fbx) and one .png texture.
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
  // every .fbx becomes one clip, named after the part after the first "_"
  // (zaven_walk.fbx -> "walk"); the standard idle/walk/talk/sit files keep the Mixamo-style names
  const STD = {idle: 'Idle', walk: 'Walking', talk: 'Talking', sit: 'Sitting'};
  const anims = {};
  for (const f of files.filter(f => /\.fbx$/i.test(f)).sort()) {
    const suf = f.replace(/\.fbx$/i, '').replace(/^[^_]*_/, '');
    anims[STD[suf] || suf] = '/in/' + f;
  }
  if (!Object.keys(anims).length) throw new Error('no .fbx files in ' + dir);
  const res = await pg.evaluate(f => window.convert(f), {base: anims.Idle || Object.values(anims)[0], anims, texture: png ? '/in/' + png : null, maxTex: 2048});
  fs.writeFileSync(path.join(root, 'models', id + '.glb'), Buffer.from(res.bytes));
  console.log(JSON.stringify(res.info), (res.bytes.length / 1e6).toFixed(2) + ' MB');
  await b.close(); srv.close();
});
