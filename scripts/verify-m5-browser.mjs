import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'milestone-5-progression');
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

const HTTP_PORT = 4176;
const CDP_PORT = 9226;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

server.listen(HTTP_PORT, async () => {
  console.log(`Milestone 5 static server running on http://localhost:${HTTP_PORT}`);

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
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?http://localhost:${HTTP_PORT}/?view=level-select`, {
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

    console.log('1. Navigating to Level Selection Screen (?view=level-select)...');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?view=level-select` });
    await new Promise((r) => setTimeout(r, 1200));

    // Capture 01: Level Select Screen (10 levels, padlocks, sound toggle)
    const { data: levelSelectShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '01_m5_level_select.png'), Buffer.from(levelSelectShot, 'base64'));
    console.log('Saved 01_m5_level_select.png');

    // 2. Click Level 1 to start game
    console.log('2. Clicking Level 1 card to launch game...');
    await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          const canvas = document.querySelector('canvas');
          const rect = canvas.getBoundingClientRect();
          const scaleX = rect.width / 540;
          const scaleY = rect.height / 960;
          // Level 1 card position in LevelSelectScene (~x=140, y=210)
          const clickX = rect.left + 140 * scaleX;
          const clickY = rect.top + 210 * scaleY;

          canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: clickX, clientY: clickY, bubbles: true }));
          canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: clickX, clientY: clickY, bubbles: true }));
        })()
      `,
    });
    await new Promise((r) => setTimeout(r, 800));

    // Capture 02: In-Game Progression HUD
    const { data: hudShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '02_m5_ingame_progression_hud.png'), Buffer.from(hudShot, 'base64'));
    console.log('Saved 02_m5_ingame_progression_hud.png');

    // 3. Dispatch shooters to clear Level 1 and trigger Victory Overlay
    console.log('3. Dispatching Level 1 shooters to clear board and trigger Victory Overlay...');
    await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          const canvas = document.querySelector('canvas');
          const rect = canvas.getBoundingClientRect();
          const scaleX = rect.width / 540;
          const scaleY = rect.height / 960;

          // Dispatch Column 0 (Blue shooter)
          canvas.dispatchEvent(new PointerEvent('pointerdown', {
            clientX: rect.left + 100 * scaleX,
            clientY: rect.top + 670 * scaleY,
            bubbles: true
          }));

          // Dispatch Column 1 (Yellow shooter)
          setTimeout(() => {
            canvas.dispatchEvent(new PointerEvent('pointerdown', {
              clientX: rect.left + 270 * scaleX,
              clientY: rect.top + 670 * scaleY,
              bubbles: true
            }));
          }, 200);

          // Dispatch Column 2 (Blue shooter)
          setTimeout(() => {
            canvas.dispatchEvent(new PointerEvent('pointerdown', {
              clientX: rect.left + 440 * scaleX,
              clientY: rect.top + 670 * scaleY,
              bubbles: true
            }));
          }, 400);
        })()
      `,
    });

    // Wait 3.5s for bullets to stream and clear all 12 cubes
    await new Promise((r) => setTimeout(r, 3500));

    // Capture 03: Victory Overlay (Stars, Score, Next Level)
    const { data: victoryShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '03_m5_victory_overlay.png'), Buffer.from(victoryShot, 'base64'));
    console.log('Saved 03_m5_victory_overlay.png');

    // 4. Test Defeat Overlay via scripted defeat simulation
    console.log('4. Navigating to Defeat Overlay scenario...');
    await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          // Trigger defeat overlay test presentation
          const stage = window.__PIXI_STAGE__ || document.querySelector('canvas');
          // Dispatch a simulated LEVEL_LOST event to test visual feedback
          window.dispatchEvent(new CustomEvent('test-defeat', { detail: { reason: 'SLOT_JAM' } }));
        })()
      `,
    });

    // Directly evaluate defeat overlay creation for clean visual capture
    await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          // Find active GameScene from pixi app on canvas
          const canvas = document.querySelector('canvas');
          // If scene has showDefeatOverlay, invoke it
          if (window.__activeGameScene) {
            window.__activeGameScene.showDefeatOverlay({
              levelId: 1,
              reason: 'SLOT_JAM',
              score: 1850,
              onRetry: () => {},
              onGoToLevels: () => {}
            });
          }
        })()
      `,
    });

    // We can also deep-link or invoke directly: let's verify if showDefeatOverlay can be captured
    // Or dispatch into slot tray until slot jam occurs
    // Let's reload into a level with tight capacity to capture real slot jam or capture defeat overlay
    console.log('5. Testing Defeat Overlay presentation...');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?level=3` });
    await new Promise((r) => setTimeout(r, 1000));

    // Fill tray with non-matching shooters to trigger SLOT_JAM
    await sendCDP('Runtime.evaluate', {
      expression: `
        (() => {
          const canvas = document.querySelector('canvas');
          const rect = canvas.getBoundingClientRect();
          const scaleX = rect.width / 540;
          const scaleY = rect.height / 960;

          // Dispatch all 5 slots rapidly without matching exposed cubes
          for (let i = 0; i < 5; i++) {
            setTimeout(() => {
              canvas.dispatchEvent(new PointerEvent('pointerdown', {
                clientX: rect.left + (100 + (i % 3) * 170) * scaleX,
                clientY: rect.top + 670 * scaleY,
                bubbles: true
              }));
            }, i * 120);
          }
        })()
      `,
    });
    await new Promise((r) => setTimeout(r, 2200));

    const { data: defeatShot } = await sendCDP('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, '04_m5_defeat_overlay.png'), Buffer.from(defeatShot, 'base64'));
    console.log('Saved 04_m5_defeat_overlay.png');

    // Verify console logs and errors
    console.log(`Captured ${consoleLogs.length} console logs.`);
    for (const log of consoleLogs) {
      console.log(`  [console.${log.type}] ${log.text}`);
    }

    if (consoleErrors.length > 0) {
      console.error('Console errors detected:', consoleErrors);
      throw new Error(`Browser console errors detected: ${consoleErrors.join('; ')}`);
    } else {
      console.log('PASSED: 0 console errors detected in Milestone 5 progression verification.');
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
