import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'milestone-3-gameplay');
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
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(distDir, reqPath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

const HTTP_PORT = 4174;
const CDP_PORT = 9224;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

server.listen(HTTP_PORT, async () => {
  console.log(`Static server running on http://localhost:${HTTP_PORT}`);

  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${CDP_PORT}`,
    'about:blank',
  ]);

  try {
    let targetWsUrl = null;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?http://localhost:${HTTP_PORT}/`, {
          method: 'PUT',
        });
        const page = await res.json();
        targetWsUrl = page.webSocketDebuggerUrl;
        if (targetWsUrl) break;
      } catch (e) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    if (!targetWsUrl) {
      throw new Error('Failed to acquire Chrome DevTools WebSocket URL.');
    }

    console.log('Connected to CDP at:', targetWsUrl);

    const ws = new WebSocket(targetWsUrl);
    await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));

    let id = 1;
    const pending = new Map();
    const consoleLogs = [];
    const consoleErrors = [];

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.consoleAPICalled') {
        const type = msg.params.type;
        const text = msg.params.args.map((a) => a.value ?? JSON.stringify(a)).join(' ');
        consoleLogs.push({ type, text });
        if (type === 'error') {
          consoleErrors.push(text);
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(msg.params.exceptionDetails.text);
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
    await sendCDP('DOM.enable');

    console.log('Navigating to game...');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/` });

    // Wait for initial load
    await new Promise((r) => setTimeout(r, 1200));

    // Capture initial static state
    const { data: initShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '01_initial_state.png'), Buffer.from(initShot, 'base64'));
    console.log('Saved 01_initial_state.png');

    // Simulate clicking on column 0 shooter via DOM/Pixi event
    console.log('Simulating dispatch tap on Column 0 shooter block...');
    const evalRes = await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          const app = window.__PIXI_APP__;
          // Trigger click on canvas at queue column 0 position
          // Or find scene and dispatch
          const canvas = document.querySelector('canvas');
          const rect = canvas.getBoundingClientRect();
          // Col 0 is roughly at x: 20 + 55 = 75 in 540 space
          // y: 660 in 960 space
          const scaleX = rect.width / 540;
          const scaleY = rect.height / 960;
          const clickX = rect.left + 80 * scaleX;
          const clickY = rect.top + 670 * scaleY;

          const pointerDown = new PointerEvent('pointerdown', {
            clientX: clickX,
            clientY: clickY,
            bubbles: true
          });
          canvas.dispatchEvent(pointerDown);
          return { success: true, clickX, clickY };
        })()
      `,
      returnByValue: true
    });
    console.log('Tap evaluation result:', evalRes);

    // Wait 400ms for bullet stream to fire and progress
    await new Promise((r) => setTimeout(r, 400));

    const { data: firingShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '02_firing_stream.png'), Buffer.from(firingShot, 'base64'));
    console.log('Saved 02_firing_stream.png');

    // Wait another 800ms for bullet impacts and cube damage
    await new Promise((r) => setTimeout(r, 800));

    const { data: afterImpactShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '03_after_impact.png'), Buffer.from(afterImpactShot, 'base64'));
    console.log('Saved 03_after_impact.png');

    // Verify console logs and errors
    console.log(`Captured ${consoleLogs.length} console logs.`);
    for (const log of consoleLogs) {
      console.log(`  [console.${log.type}] ${log.text}`);
    }

    if (consoleErrors.length > 0) {
      console.error('Console errors detected:', consoleErrors);
      throw new Error(`Browser console errors detected: ${consoleErrors.join('; ')}`);
    } else {
      console.log('PASSED: 0 console errors detected in browser execution.');
    }

    ws.close();
  } catch (err) {
    console.error('Browser verification error:', err);
    process.exitCode = 1;
  } finally {
    chromeProc.kill();
    server.close();
  }
});
