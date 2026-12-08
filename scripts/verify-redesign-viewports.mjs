import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'redesign-verification');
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

const HTTP_PORT = 4174;
const CDP_PORT = 9230;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

server.listen(HTTP_PORT, async () => {
  console.log(`[Redesign Verification] Server running on http://localhost:${HTTP_PORT}`);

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

    console.log('[Redesign Verification] Connected to CDP');

    const ws = new WebSocket(targetWsUrl);
    await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));

    let id = 1;
    const pending = new Map();
    const consoleErrors = [];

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
      console.log(`[Screenshot Saved] ${filename}`);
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
      await new Promise((r) => setTimeout(r, 250));
    };

    // Wait for canvas
    for (let i = 0; i < 30; i++) {
      if (await evalInPage('!!document.querySelector("canvas")')) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    // 1. Level Select Scene on Mobile (390 x 844)
    await evalInPage('window.location.href = "/?view=level-select"');
    await new Promise((r) => setTimeout(r, 600));
    await setViewport(390, 844, 2);
    await captureShot('01_redesign_level_select_390x844.png');

    // 2. Gameplay on Mobile (390 x 844)
    await evalInPage('window.location.href = "/?level=1"');
    await new Promise((r) => setTimeout(r, 700));
    await setViewport(390, 844, 2);
    // Dispatch one shooter to show active shooter in slot tray
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) scene.queueView.emit('dispatch', 0);
      })()
    `);
    await new Promise((r) => setTimeout(r, 500));
    await captureShot('02_redesign_gameplay_390x844.png');

    // 3. Gameplay on Large Mobile (430 x 932)
    await setViewport(430, 932, 2);
    await captureShot('03_redesign_gameplay_430x932.png');

    // 4. Gameplay on Native Logical Viewport (540 x 960)
    await setViewport(540, 960, 2);
    await captureShot('04_redesign_gameplay_540x960.png');

    // 5. Gameplay on Desktop (1920 x 1080)
    await setViewport(1920, 1080, 1);
    await captureShot('05_redesign_gameplay_1920x1080.png');

    // 6. Victory Overlay (390 x 844)
    await setViewport(390, 844, 2);
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) {
          scene.showVictoryOverlay({
            levelId: 1,
            score: 7250,
            bestScore: 7250,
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
    await captureShot('06_redesign_victory_390x844.png');

    // Clean victory overlay
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene && scene.victoryOverlay) {
          scene.removeChild(scene.victoryOverlay);
          scene.victoryOverlay.destroy({ children: true });
          scene.victoryOverlay = null;
        }
      })()
    `);

    // 7. Defeat Overlay (390 x 844)
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) {
          scene.showDefeatOverlay({
            levelId: 1,
            reason: 'slots_full',
            score: 3450,
            onRetry: () => {},
            onGoToLevels: () => {},
          });
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 400));
    await captureShot('07_redesign_defeat_390x844.png');

    // Clean defeat overlay
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene && scene.defeatOverlay) {
          scene.removeChild(scene.defeatOverlay);
          scene.defeatOverlay.destroy({ children: true });
          scene.defeatOverlay = null;
        }
      })()
    `);

    // 8. Pause Overlay (390 x 844)
    await evalInPage(`
      (() => {
        const scene = window.__activeGameScene;
        if (scene) {
          scene.showPauseOverlay(1, 'First Blast');
        }
      })()
    `);
    await new Promise((r) => setTimeout(r, 400));
    await captureShot('08_redesign_pause_390x844.png');

    console.log(`\n[Redesign Verification] Console Errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) {
      console.error(consoleErrors);
    }

    ws.close();
    chromeProc.kill();
    server.close();
    process.exit(consoleErrors.length > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error in redesign verification:', err);
    chromeProc.kill();
    server.close();
    process.exit(1);
  }
});
