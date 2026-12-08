import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'milestone-7-hardening');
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

const HTTP_PORT = 4178;
const CDP_PORT = 9228;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

server.listen(HTTP_PORT, async () => {
  console.log(`[M7 Verification] Server listening on http://localhost:${HTTP_PORT}`);

  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    `--remote-debugging-port=${CDP_PORT}`,
    'about:blank',
  ]);

  try {
    let targetWsUrl = null;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?http://localhost:${HTTP_PORT}/?level=1`, {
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

    console.log('[M7 Verification] Connected to CDP at:', targetWsUrl);

    const ws = new WebSocket(targetWsUrl);
    await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));

    let id = 1;
    const pending = new Map();
    const consoleErrors = [];

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.consoleAPICalled') {
        const type = msg.params.type;
        const text = msg.params.args.map((a) => a.value ?? JSON.stringify(a)).join(' ');
        if (type === 'error') {
          consoleErrors.push(text);
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text;
        console.error('Exception in page:', desc);
        consoleErrors.push(desc);
      } else if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const msgId = id++;
        pending.set(msgId, { resolve, reject });
        ws.send(JSON.stringify({ id: msgId, method, params }));
      });

    await send('Runtime.enable');
    await send('Page.enable');
    await send('DOM.enable');

    const evalInPage = async (expr) => {
      const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      return res.result?.value;
    };

    const captureShot = async (filename) => {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const filePath = path.join(artifactsDir, filename);
      fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
      console.log(`[M7 Verification] Saved screenshot: ${filename} (${data.length} b64 chars)`);
      return filePath;
    };

    const setViewport = async (width, height, dpr = 2) => {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: dpr,
        mobile: width <= 768,
      });
      await evalInPage('window.dispatchEvent(new Event("resize"))');
      await new Promise((r) => setTimeout(r, 200));
    };

    // Wait for Pixi canvas
    let canvasFound = false;
    for (let i = 0; i < 30; i++) {
      canvasFound = await evalInPage('!!document.querySelector("canvas")');
      if (canvasFound) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    console.log('[M7 Verification] PixiJS Canvas Ready:', canvasFound);

    // 1. Mobile Portrait 390x844 (iPhone 13/14) - Level 1 Gameplay
    await setViewport(390, 844, 2);
    await new Promise((r) => setTimeout(r, 300));
    await captureShot('01_m7_mobile_390x844.png');

    // 2. Mobile Portrait 412x915 (Pixel 7/8) - Level Select Scene
    await evalInPage('window.location.href = "/?view=level-select"');
    await new Promise((r) => setTimeout(r, 500));
    await setViewport(412, 915, 2.6);
    await captureShot('02_m7_mobile_412x915.png');

    // 3. Tablet Portrait 768x1024 (iPad) - Level Select Scene
    await setViewport(768, 1024, 2);
    await captureShot('03_m7_tablet_768x1024.png');

    // 4. Stress Test: Level 10 with rapid shooter dispatches, bullets, particles
    await evalInPage('window.location.href = "/?level=10"');
    await new Promise((r) => setTimeout(r, 600));
    await setViewport(390, 844, 2);

    // Dispatch 3 shooters into slots rapidly
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) {
          scene.queueView.emit('dispatch', 1);
          scene.queueView.emit('dispatch', 2);
          scene.queueView.emit('dispatch', 3);
        }
      })()
    `);

    // Let simulation run for 60 frames while profiling FPS & frame times
    const perfStats = await evalInPage(`
      new Promise((resolve) => {
        const frameTimes = [];
        let lastTime = performance.now();
        let frameCount = 0;

        function recordFrame() {
          const now = performance.now();
          const dt = now - lastTime;
          lastTime = now;
          frameTimes.push(dt);
          frameCount++;

          if (frameCount < 80) {
            requestAnimationFrame(recordFrame);
          } else {
            // Discard first warmup frame
            const times = frameTimes.slice(1);
            const sum = times.reduce((a, b) => a + b, 0);
            const avgDt = sum / times.length;
            const maxDt = Math.max(...times);
            const minDt = Math.min(...times);
            const avgFps = 1000 / avgDt;
            const minFps = 1000 / maxDt;

            const jsHeapMb = performance.memory ? (performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2) : 'N/A';

            resolve({
              totalFrames: times.length,
              avgFps: Math.round(avgFps),
              minFps: Math.round(minFps),
              avgFrameTimeMs: avgDt.toFixed(2),
              maxFrameTimeMs: maxDt.toFixed(2),
              minFrameTimeMs: minDt.toFixed(2),
              jsHeapMb,
            });
          }
        }
        requestAnimationFrame(recordFrame);
      })
    `);

    console.log('[M7 Verification] Empirical Performance Metrics under Heavy Simulation:');
    console.log(`  • Average FPS: ${perfStats.avgFps}`);
    console.log(`  • Minimum FPS: ${perfStats.minFps}`);
    console.log(`  • Avg Frame Time: ${perfStats.avgFrameTimeMs} ms`);
    console.log(`  • Max Frame Time: ${perfStats.maxFrameTimeMs} ms`);
    console.log(`  • JS Heap Memory: ${perfStats.jsHeapMb} MB`);

    await captureShot('04_m7_gameplay_stress.png');

    console.log('[M7 Verification] Console Errors Count:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error('[M7 Verification] Encountered Console Errors:', consoleErrors);
    }

    ws.close();
    chromeProc.kill();
    server.close();

    if (consoleErrors.length > 0) {
      process.exit(1);
    } else {
      console.log('[M7 Verification] ALL VERIFICATION CHECKS PASSED SUCCESSFULLY!');
      process.exit(0);
    }
  } catch (err) {
    console.error('[M7 Verification] FATAL ERROR:', err);
    chromeProc.kill();
    server.close();
    process.exit(1);
  }
});
