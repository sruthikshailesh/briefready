import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/analyze.js';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/engine.js', ['engine.js', 'text/javascript']]
]);

export const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/api/analyze') {
    if (req.method === 'POST') {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 32_000) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(chunk);
      }
      req.body = Buffer.concat(chunks).toString('utf8');
    }
    await handler(req, res);
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const page = files.get(path);
  if (!page) {
    res.writeHead(404).end('Page not found');
    return;
  }
  try {
    const content = await readFile(new URL(`./public/${page[0]}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': `${page[1]}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    res.writeHead(500).end('Could not load the workspace');
  }
});

if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.PORT || 4173);
  server.listen(port, '127.0.0.1', () => console.log(`BriefReady available at http://127.0.0.1:${port}`));
}
