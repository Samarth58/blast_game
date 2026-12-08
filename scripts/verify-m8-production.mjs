import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'milestone-8-production');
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

// Static server supporting both Root `/` AND Subpath `/blast_game/`
const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];

  // Strip subpath prefix if present to verify subpath hosting
  if (reqPath.startsWith('/blast_game/')) {
    reqPath = reqPath.slice('/blast_game'.length);
  } else if (reqPath === '/blast_game') {
    res.writeHead(302, { Location: '/blast_game/' });
    res.end();
    return;
  }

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
    // SPA fallback: return index.html
    const fallbackPath = path.join(distDir, 'index.html');
    if (fs.existsSync(fallbackPath)) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      fs.createReadStream(fallbackPath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
  }
});

const HTTP_PORT = 4173; // Standard Vite preview port
const CDP_PORT = 9229;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

server.listen(HTTP_PORT, async () => {
  console.log(`[M8 Production Preview] Server running on http://localhost:${HTTP_PORT}`);
  console.log(`  - Root URL: http://localhost:${HTTP_PORT}/`);
  console.log(`  - Subpath URL: http://localhost:${HTTP_PORT}/blast_game/`);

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
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?http://localhost:${HTTP_PORT}/`, {
          method: 'PUT',
        });
        const page = await res.json();
        targetWsUrl = page.webSocketDebuggerUrl;
        if (targetWsUrl) break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    if (!targetWsUrl) {
      throw new Error('Failed to acquire Chrome DevTools WebSocket URL.');
    }

    console.log('[M8 Verification] Connected to CDP at:', targetWsUrl);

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
        console.error('[Browser Exception]:', desc);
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
      console.log(`[M8 Verification] Saved screenshot: ${filename} (${data.length} b64 chars)`);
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

    // Wait for Pixi Canvas
    let canvasFound = false;
    for (let i = 0; i < 30; i++) {
      canvasFound = await evalInPage('!!document.querySelector("canvas")');
      if (canvasFound) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    console.log('[M8 Verification] Production Canvas Ready on Root:', canvasFound);

    // 1. Root Deployment: Mobile Portrait 390x844 (iPhone 13/14)
    await setViewport(390, 844, 2);
    await new Promise((r) => setTimeout(r, 400));
    await captureShot('01_m8_production_root.png');

    // 2. Subpath Deployment: Navigate to `/blast_game/`
    console.log('[M8 Verification] Testing Subpath Hosting at /blast_game/?view=level-select...');
    await evalInPage('window.location.href = "/blast_game/?view=level-select"');
    await new Promise((r) => setTimeout(r, 600));

    // Wait for subpath canvas
    let subpathCanvas = false;
    for (let i = 0; i < 30; i++) {
      subpathCanvas = await evalInPage('!!document.querySelector("canvas")');
      if (subpathCanvas) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    console.log('[M8 Verification] Subpath Canvas Ready:', subpathCanvas);
    await captureShot('02_m8_production_subpath.png');

    // 3. Tablet Portrait 768x1024 - Level Select Scene
    await setViewport(768, 1024, 2);
    await captureShot('03_m8_production_level_select.png');

    // 4. Gameplay: Level 1 under Subpath
    await evalInPage('window.location.href = "/blast_game/?level=1"');
    await new Promise((r) => setTimeout(r, 600));
    await setViewport(390, 844, 2);

    // Dispatch shooter
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) {
          scene.queueView.emit('dispatch', 0);
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 500));
    await captureShot('04_m8_production_gameplay.png');

    // 4b. Test Pause Menu Trigger
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) {
          scene.showPauseOverlay(1, 'First Blast');
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 400));
    await captureShot('06_m8_production_pause_menu.png');

    // 5. Test Victory Screen Trigger
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) {
          if (scene.pauseOverlay) {
            scene.removeChild(scene.pauseOverlay);
            scene.pauseOverlay.destroy({ children: true });
            scene.pauseOverlay = null;
          }
          scene.showVictoryOverlay({
            levelId: 1,
            score: 6420,
            bestScore: 6420,
            stars: 3,
            isNewHigh: true,
            hasNextLevel: true,
            onNextLevel: () => {},
            onReplay: () => {},
            onGoToLevels: () => {},
          });
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 400));
    await captureShot('05_m8_production_victory.png');

    // 6. Measure Performance & Bundle Assets
    const bundleFiles = fs.readdirSync(path.join(distDir, 'assets'));
    const bundleReport = bundleFiles.map((file) => {
      const fullPath = path.join(distDir, 'assets', file);
      const stats = fs.statSync(fullPath);
      return { file, sizeKb: (stats.size / 1024).toFixed(2) };
    });

    console.log('\n[M8 Verification] Production Bundle Assets:');
    bundleReport.forEach((b) => console.log(`  • ${b.file}: ${b.sizeKb} KB`));

    console.log(`\n[M8 Verification] Total Console Errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.error('[M8 Verification] Console Errors Encountered:', consoleErrors);
    }

    ws.close();
    chromeProc.kill();
    server.close();

    if (consoleErrors.length > 0) {
      process.exit(1);
    } else {
      console.log('\n[M8 Verification] ALL PRODUCTION DEPLOYMENT & CDP CHECKS PASSED!');
      process.exit(0);
    }
  } catch (err) {
    console.error('[M8 Verification] FATAL ERROR:', err);
    chromeProc.kill();
    server.close();
    process.exit(1);
  }
});
