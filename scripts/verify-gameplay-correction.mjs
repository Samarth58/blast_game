import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'gameplay-correction');
if (!fs.existsSync(artifactsDir)) {
  fs.mkdirSync(artifactsDir, { recursive: true });
}

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
  const filePath = path.join(distDir, reqPath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

const HTTP_PORT = 4179;
const CDP_PORT = 9231;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

server.listen(HTTP_PORT, async () => {
  console.log(`Static server running on http://localhost:${HTTP_PORT}`);

  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--no-sandbox',
    '--disable-gpu',
    '--window-size=540,960',
    'about:blank',
  ]);

  let ws;
  const consoleErrors = [];

  try {
    await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const targets = await res.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];

    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
    });

    let id = 1;
    const pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = msg.params.args.map((a) => a.value ?? JSON.stringify(a)).join(' ');
        consoleErrors.push(text);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text;
        consoleErrors.push(desc);
      } else if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });

    const sendCDP = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const msgId = id++;
        pending.set(msgId, { resolve, reject });
        ws.send(JSON.stringify({ id: msgId, method, params }));
      });

    await sendCDP('Page.enable');
    await sendCDP('Runtime.enable');

    const clickLogical = async (lx, ly) => {
      await sendCDP('Runtime.evaluate', {
        expression: `(() => {
          const canvas = document.querySelector('canvas');
          const rect = canvas.getBoundingClientRect();
          const scaleX = rect.width / 540;
          const scaleY = rect.height / 960;
          const cx = rect.left + ${lx} * scaleX;
          const cy = rect.top + ${ly} * scaleY;
          canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, bubbles: true }));
          canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: cx, clientY: cy, bubbles: true }));
        })()`,
      });
    };

    const snap = async (filename) => {
      const { data } = await sendCDP('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(artifactsDir, filename), Buffer.from(data, 'base64'));
      console.log('Saved', filename);
    };

    // 1. Open Level Select and launch Level 1
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?view=level-select` });
    await new Promise((r) => setTimeout(r, 1200));
    await clickLogical(270, 315); // PLAY LEVEL 1 button
    await new Promise((r) => setTimeout(r, 900));
    await snap('01_level1_initial.png');

    // 2. Dispatch both Level 1 shooters (col 0 and col 1)
    // For 2 cols: availableW=476, colWidth=232, col0 center x=148, col1 center x=392, row0 y=689
    await clickLogical(148, 689);
    await new Promise((r) => setTimeout(r, 250));
    await clickLogical(392, 689);
    await new Promise((r) => setTimeout(r, 2500));
    await snap('02_level1_shooting_gravity.png');

    // 3. Wait for Level 1 to complete (50 shots at 5/s = 10s + travel)
    await new Promise((r) => setTimeout(r, 10000));
    await snap('03_level1_victory.png');

    // 4. Open Level Select and launch Level 2
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?view=level-select` });
    await new Promise((r) => setTimeout(r, 1200));
    await clickLogical(400, 470); // Level 2 card
    await new Promise((r) => setTimeout(r, 900));
    await snap('04_level2_initial.png');

    // 5. Dispatch Level 2 Col 0 (yellow 20) & Col 1 (blue 20) to trigger top replenishment
    // For 3 cols: col0 center x=107, col1 center x=270, col2 center x=433, row0 y=689
    await clickLogical(107, 689);
    await new Promise((r) => setTimeout(r, 300));
    await clickLogical(270, 689);
    await new Promise((r) => setTimeout(r, 4000));
    await snap('05_level2_top_replenishment.png');

    console.log('Console errors:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error(consoleErrors);
      process.exitCode = 1;
    }
  } finally {
    if (ws) ws.close();
    chromeProc.kill();
    server.close();
  }
});
