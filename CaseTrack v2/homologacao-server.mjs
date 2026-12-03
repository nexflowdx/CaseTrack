import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { geminiReview } from './gemini-review.mjs';

const assets = Object.freeze({'/':'index.html', '/index.html':'index.html','/style.css':'style.css','/core.js':'core.js','/app.js':'app.js','/sw.js':'sw.js'});
const types = { html:'text/html; charset=utf-8', js:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8' };
const port = 8765;
const server = createServer(async (req,res) => {
  try {
    const url = new URL(req.url, 'http://localhost:' + port);
    if (url.pathname === '/api/gemini-homologacao') {
      const chunks = []; let total = 0;
      for await (const chunk of req) {
        total += chunk.length;
        if (total > 256) { res.writeHead(413).end(); return; }
        chunks.push(chunk);
      }
      const method = req.method;
      const target = 'http://' + (req.headers.host || 'localhost:' + port) + url.pathname;
      const request = new Request(target, {method,headers:req.headers,
        body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks)});
      const out = await geminiReview(request,process.env);
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    const asset = Object.hasOwn(assets,url.pathname) && assets[url.pathname];
    if (!asset || req.method !== 'GET') { res.writeHead(404).end(); return; }
    const bytes = await readFile(new URL(asset,import.meta.url));
    res.writeHead(200,{'content-type':types[asset.split('.').pop()], 'x-content-type-options':'nosniff'});
    res.end(bytes);
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.listen(port,'127.0.0.1',() => console.log('Homologação local: http://localhost:' + port));
