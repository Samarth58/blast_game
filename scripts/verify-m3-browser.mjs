import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'milestone-3');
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

const HTTP_PORT = 4173;
const CDP_PORT = 9223;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

server.listen(HTTP_PORT, async () => {
  console.log(`Static server running on http://localhost:${HTTP_PORT}`);

  // Launch Chrome with remote debugging
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${CDP_PORT}`,
    'about:blank',
  ]);

  try {
    // Wait for Chrome CDP port to open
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

    // Use native WebSocket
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

    // Enable domains
    await sendCDP('Page.enable');
    await sendCDP('Runtime.enable');
    await sendCDP('DOM.enable');

    // Navigate to local test app
    console.log('Navigating to http://localhost:4173/ ...');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/` });

    // Wait for page load and rendering
    await new Promise((r) => setTimeout(r, 1500));

    // Verify console logs
    console.log(`Captured ${consoleLogs.length} console logs.`);
    for (const log of consoleLogs) {
      console.log(`  [console.${log.type}] ${log.text}`);
    }

    if (consoleErrors.length > 0) {
      console.error('Console errors detected:', consoleErrors);
      throw new Error(`Browser console errors detected: ${consoleErrors.join('; ')}`);
    } else {
      console.log('PASSED: 0 console errors detected in browser.');
    }

    const viewports = [
      { name: 'viewport_390x844.png', width: 390, height: 844 },
      { name: 'viewport_540x960.png', width: 540, height: 960 },
      { name: 'viewport_1920x1080.png', width: 1920, height: 1080 },
    ];

    for (const vp of viewports) {
      console.log(`Setting viewport ${vp.width}x${vp.height}...`);
      await sendCDP('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.width < 600,
      });

      // Dispatch window resize event in page context
      await sendCDP('Runtime.evaluate', {
        expression: 'window.dispatchEvent(new Event("resize"));',
      });

      await new Promise((r) => setTimeout(r, 600));

      const { data } = await sendCDP('Page.captureScreenshot', {
        format: 'png',
      });

      const outPath = path.join(artifactsDir, vp.name);
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
      const fileSize = fs.statSync(outPath).size;
      console.log(`Saved screenshot: ${outPath} (${fileSize} bytes)`);
    }

    ws.close();
  } catch (err) {
    console.error('Verification error:', err);
    process.exitCode = 1;
  } finally {
    chromeProc.kill();
    server.close();
  }
});
