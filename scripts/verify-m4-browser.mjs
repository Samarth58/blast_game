import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'milestone-4-visuals');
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

const HTTP_PORT = 4175;
const CDP_PORT = 9225;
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
        const desc = msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text;
        console.error('Exception thrown in page:', desc);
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
    await sendCDP('DOM.enable');

    console.log('Navigating to game...');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/` });

    // Wait for initial render
    await new Promise((r) => setTimeout(r, 1200));

    // Capture initial 3D candy blocks and polished layout
    const { data: initShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '01_m4_initial_board.png'), Buffer.from(initShot, 'base64'));
    console.log('Saved 01_m4_initial_board.png');

    // Simulate clicking on column 0 shooter (Yellow shooter with 20 ammo)
    console.log('Simulating dispatch tap on Column 0 shooter...');
    await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          const canvas = document.querySelector('canvas');
          const rect = canvas.getBoundingClientRect();
          const scaleX = rect.width / 540;
          const scaleY = rect.height / 960;
          const clickX = rect.left + 80 * scaleX;
          const clickY = rect.top + 670 * scaleY;

          canvas.dispatchEvent(new PointerEvent('pointerdown', {
            clientX: clickX,
            clientY: clickY,
            bubbles: true
          }));
        })()
      `,
    });

    // Capture mid-flight dispatch slide (approx 100ms in)
    await new Promise((r) => setTimeout(r, 100));
    const { data: slideShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '02_m4_dispatch_slide.png'), Buffer.from(slideShot, 'base64'));
    console.log('Saved 02_m4_dispatch_slide.png');

    // Wait for shooter to settle, bullets to stream and impact cubes (600ms)
    await new Promise((r) => setTimeout(r, 600));
    const { data: particleShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '03_m4_particle_burst.png'), Buffer.from(particleShot, 'base64'));
    console.log('Saved 03_m4_particle_burst.png');

    // Dispatch next shooters (Col 1, Col 2) to test rapid multi-slot shooting
    console.log('Dispatching shooters from Column 1 and Column 2...');
    await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          const canvas = document.querySelector('canvas');
          const rect = canvas.getBoundingClientRect();
          const scaleX = rect.width / 540;
          const scaleY = rect.height / 960;

          // Col 1 tap
          canvas.dispatchEvent(new PointerEvent('pointerdown', {
            clientX: rect.left + 200 * scaleX,
            clientY: rect.top + 670 * scaleY,
            bubbles: true
          }));

          setTimeout(() => {
            // Col 2 tap
            canvas.dispatchEvent(new PointerEvent('pointerdown', {
              clientX: rect.left + 320 * scaleX,
              clientY: rect.top + 670 * scaleY,
              bubbles: true
            }));
          }, 150);
        })()
      `,
    });

    await new Promise((r) => setTimeout(r, 1000));

    // Capture dynamic multi-stream and HUD update
    const { data: multiStreamShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '04_m4_multi_stream.png'), Buffer.from(multiStreamShot, 'base64'));
    console.log('Saved 04_m4_multi_stream.png');

    // Verify console logs and errors
    console.log(`Captured ${consoleLogs.length} console logs.`);
    for (const log of consoleLogs) {
      console.log(`  [console.${log.type}] ${log.text}`);
    }

    if (consoleErrors.length > 0) {
      console.error('Console errors detected:', consoleErrors);
      throw new Error(`Browser console errors detected: ${consoleErrors.join('; ')}`);
    } else {
      console.log('PASSED: 0 console errors detected in Milestone 4 visual verification.');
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
