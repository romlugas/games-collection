import http from 'node:http';
const names = Array.from({length: 24}, (_, i) => `FAKE GAME ${i + 1}`);
http.createServer((req, res) => {
  if (req.url === '/health') { res.end('{"ok":true}'); return; }
  if (req.url === '/analyze') {
    req.resume(); req.on('end', () => setTimeout(() => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ candidates: names.map((t, i) => ({ text: t, confidence: 0.9, platformHint: i % 2 ? 'PS3' : null })) }));
    }, 4000));
    return;
  }
  res.statusCode = 404; res.end();
}).listen(8000);
