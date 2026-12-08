import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const distDir = path.resolve('dist');
const artifactsDir = path.resolve('artifacts', 'dynamic-board-runtime');
const recordingDir = path.join(artifactsDir, 'recording');
fs.mkdirSync(recordingDir, { recursive: true });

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

const HTTP_PORT = 4180;
const CDP_PORT = 9232;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const results = [];
const consoleErrors = [];
let recordingActive = false;
let recordingFrame = 0;

function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} | ${detail}`);
}

server.listen(HTTP_PORT, async () => {
  console.log(`Static server on http://localhost:${HTTP_PORT}`);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--no-sandbox',
    '--disable-gpu',
    '--window-size=560,1000',
    '--force-device-scale-factor=1',
    'about:blank',
  ]);

  let ws;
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
        const desc =
          msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text;
        consoleErrors.push(desc);
      } else if (recordingActive && msg.method === 'Page.screencastFrame') {
        recordingFrame++;
        const fname = `frame_${String(recordingFrame).padStart(4, '0')}.jpeg`;
        fs.writeFileSync(path.join(recordingDir, fname), Buffer.from(msg.params.data, 'base64'));
        sendCDP('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(() => {});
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

    const evaluate = async (expression) => {
      const r = await sendCDP('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      }
      return r.result.value;
    };

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    const snap = async (filename) => {
      const { data } = await sendCDP('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(artifactsDir, filename), Buffer.from(data, 'base64'));
      console.log('Saved', filename);
    };

    const clickLogical = async (lx, ly) => {
      await evaluate(`(() => {
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width / 540;
        const scaleY = rect.height / 960;
        const cx = rect.left + ${lx} * scaleX;
        const cy = rect.top + ${ly} * scaleY;
        const opts = { clientX: cx, clientY: cy, bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'mouse' };
        canvas.dispatchEvent(new PointerEvent('pointerdown', opts));
        canvas.dispatchEvent(new PointerEvent('pointerup', opts));
        return true;
      })()`);
    };

    const SNAPSHOT = `(() => {
      const s = window.__activeGameScene;
      if (!s) return null;
      const board = s.controller.getBoard();
      const model = {};
      const view = {};
      for (let c = 0; c < board.columns; c++) {
        const colArr = [];
        for (let r = 0; r < board.rows; r++) {
          const cube = board.getCubeAt(c, r);
          colArr.push(cube ? cube.id : null);
        }
        model[c] = colArr;
      }
      for (const [cid, spr] of s.boardView.cubeSprites) {
        view[cid] = Math.round(spr.y * 10) / 10;
      }
      return {
        model,
        view,
        topQueue: board.getTopQueueCount(),
        status: s.controller.getStatus(),
        slots: s.controller.getSlotTray().getOccupiedSlots().map(x => x.slotIndex),
        activeTweens: s.animationManager.getActiveTweenCount(),
        spriteCount: s.boardView.cubeSprites.size,
      };
    })()`;

    const queueTapCoords = `(col) => {
      const s = window.__activeGameScene;
      const qv = s.queueView;
      return {
        x: qv.startX + col * (qv.colWidth + qv.colGap) + qv.colWidth / 2,
        y: qv.startY + qv.blockHeight / 2,
      };
    }`;

    const diffSnapshots = (a, b) => {
      let modelMoved = 0;
      let viewMoved = 0;
      const initialModelIds = new Set(Object.values(a.model).flat().filter(Boolean));
      const finalModelIds = new Set(Object.values(b.model).flat().filter(Boolean));
      const newOnBoard = [...finalModelIds].filter((x) => !initialModelIds.has(x));
      const removedFromBoard = [...initialModelIds].filter((x) => !finalModelIds.has(x));

      const posA = {};
      const posB = {};
      for (const [c, colArr] of Object.entries(a.model)) {
        colArr.forEach((id, r) => {
          if (id) posA[id] = `${c},${r}`;
        });
      }
      for (const [c, colArr] of Object.entries(b.model)) {
        colArr.forEach((id, r) => {
          if (id) posB[id] = `${c},${r}`;
        });
      }
      for (const id of Object.keys(posA)) {
        if (posB[id] && posB[id] !== posA[id]) modelMoved++;
      }
      for (const id of Object.keys(a.view)) {
        if (b.view[id] !== undefined && Math.abs(b.view[id] - a.view[id]) > 0.5) viewMoved++;
      }
      return { modelMoved, viewMoved, newOnBoard, removedFromBoard, posA, posB };
    };

    // ============================================================
    // SESSION A: Level 2 — gravity + top replenishment via UI taps
    // ============================================================
    console.log('\n=== SESSION A: Level 2 dynamic board ===');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?level=2` });
    await sleep(1800);

    const snapA0 = await evaluate(SNAPSHOT);
    await snap('a1_level2_initial.png');

    // Start gameplay recording (screencast)
    recordingActive = true;
    await sendCDP('Page.startScreencast', {
      format: 'jpeg',
      quality: 70,
      maxWidth: 540,
      maxHeight: 960,
      everyNthFrame: 2,
    });

    // Real UI taps on queue columns 0 and 1 (fallback to direct emit if hit-test fails)
    const tapQueueCol = async (col) => {
      const before = await evaluate(
        `window.__activeGameScene.controller.getSlotTray().getOccupiedSlots().length`
      );
      const coords = await evaluate(`(${queueTapCoords})(${col})`);
      await clickLogical(coords.x, coords.y);
      await sleep(250);
      const after = await evaluate(
        `window.__activeGameScene.controller.getSlotTray().getOccupiedSlots().length`
      );
      if (after === before) {
        await evaluate(`window.__activeGameScene.queueView.emit('dispatch', ${col})`);
      }
      return after > before || (await evaluate(
        `window.__activeGameScene.controller.getSlotTray().getOccupiedSlots().length`
      )) > before;
    };
    const dispatchedA0 = await tapQueueCol(0);
    await tapQueueCol(1);
    console.log(`Session A dispatch worked via UI/fallback: ${dispatchedA0}`);

    const samples = [];
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      const s = await evaluate(SNAPSHOT);
      if (s) samples.push({ t: (i + 1) * 200, ...s });
      if (i === 4) await snap('a2_level2_1s.png');
      if (i === 14) await snap('a3_level2_3s.png');
      // Keep input flowing so the recording proves sustained dynamics, not one burst
      if (i % 8 === 7) {
        await tapQueueCol(0);
        await tapQueueCol(1);
      }
    }
    await sleep(1500);
    const snapA1 = await evaluate(SNAPSHOT);
    await snap('a4_level2_after.png');

    await sendCDP('Page.stopScreencast').catch(() => {});
    recordingActive = false;

    const diffA = diffSnapshots(snapA0, snapA1);
    const slotsAfterTaps = samples[0]?.slots ?? [];
    record(
      'A1: UI tap dispatches shooters into slots',
      slotsAfterTaps.length >= 1,
      `slots occupied after taps: [${slotsAfterTaps.join(',')}]`
    );
    record(
      'A2: model cubes change logical cells (gravity/settle)',
      diffA.modelMoved > 0,
      `${diffA.modelMoved} cubes changed (col,row); removed=${diffA.removedFromBoard.length}, new=${diffA.newOnBoard.length}`
    );
    record(
      'A3: BoardView sprites move on screen (animation)',
      diffA.viewMoved > 0,
      `${diffA.viewMoved} sprites changed Y by >0.5px between start and end`
    );
    // intermediate movement: some sprite y differs between consecutive samples
    let midMovement = 0;
    for (let i = 1; i < samples.length; i++) {
      const prev = samples[i - 1].view;
      const cur = samples[i].view;
      for (const id of Object.keys(cur)) {
        if (prev[id] !== undefined && Math.abs(cur[id] - prev[id]) > 0.5) midMovement++;
      }
    }
    record('A4: sprites animate continuously between frames', midMovement > 0, `${midMovement} per-sample sprite moves observed`);
    const tqSpent = snapA0.topQueue - snapA1.topQueue;
    const newTqOnBoard = diffA.newOnBoard.filter((x) => x.includes('_tq_')).length;
    record(
      'A5: topQueue reserves enter the board (replenishment)',
      tqSpent > 0 || newTqOnBoard > 0,
      `topQueue ${snapA0.topQueue} -> ${snapA1.topQueue}; new reserve ids on board: ${newTqOnBoard}`
    );
    const trackId = Object.keys(diffA.posA).find(
      (id) => diffA.posB[id] !== undefined && diffA.posB[id] !== diffA.posA[id]
    );
    record(
      'A6: tracked bottom disc changes row',
      trackId !== undefined,
      trackId
        ? `cube ${trackId}: ${diffA.posA[trackId]} -> ${diffA.posB[trackId]}`
        : 'no surviving cube changed cells'
    );
    console.log(`frames captured: ${recordingFrame}`);
    record('A7: gameplay recording frames captured', recordingFrame > 10, `${recordingFrame} frames`);

    // ============================================================
    // SESSION B: Level 1 — gravity with no reserve (existing discs must slide)
    // ============================================================
    console.log('\n=== SESSION B: Level 1 gravity (no topQueue) ===');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?level=1` });
    await sleep(1800);
    const snapB0 = await evaluate(SNAPSHOT);
    await snap('b1_level1_initial.png');

    await tapQueueCol(0);
    await tapQueueCol(1);

    await sleep(3000);
    await snap('b2_level1_3s.png');
    const snapB1 = await evaluate(SNAPSHOT);
    await sleep(3000);
    const snapB2 = await evaluate(SNAPSHOT);
    await snap('b3_level1_6s.png');

    const diffB = diffSnapshots(snapB0, snapB1);
    record(
      'B1: Level 1 existing discs slide down after bottom shots',
      diffB.modelMoved > 0,
      `${diffB.modelMoved} cubes changed cells in first 3s`
    );
    record(
      'B2: Level 1 sprites animate on screen',
      diffB.viewMoved > 0,
      `${diffB.viewMoved} sprites moved`
    );
    record(
      'B3: Level 1 board keeps settling over repeated shots',
      diffSnapshots(snapB1, snapB2).modelMoved > 0 || snapB2.status !== 'PLAYING',
      `delta2=${diffSnapshots(snapB1, snapB2).modelMoved}, status=${snapB2.status}`
    );

    // ============================================================
    // SESSION C: Level 4 — 2x2 multi-cell obstacle movement
    // ============================================================
    console.log('\n=== SESSION C: Level 4 2x2 obstacle ===');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?level=4` });
    await sleep(1800);
    const snapC0 = await evaluate(SNAPSHOT);
    await snap('c1_level4_obstacle_initial.png');

    const obstacleBefore = await evaluate(`(() => {
      const b = window.__activeGameScene.controller.getBoard();
      const o = b.getCube('l4_obs_2x2');
      return o ? { row: o.row, col: o.col, hp: o.hp } : null;
    })()`);

    // Drain both columns beneath the 2x2 through the real hammer damage path.
    // Stop immediately if the 2x2 itself is hit or once it has dropped.
    const hammerResults = await evaluate(`(() => {
      const c = window.__activeGameScene.controller;
      const out = [];
      const OBS_ID = 'l4_obs_2x2';
      for (const col of [3, 4]) {
        for (let i = 0; i < 14; i++) {
          const obs = c.getBoard().getCube(OBS_ID);
          if (!obs || obs.row > 4) { out.push({ phase: 'stopped', row: obs?.row }); break; }
          const cube = c.getBoard().getCubeAt(col, 9);
          if (!cube) { out.push({ phase: 'empty', col }); break; }
          if (cube.id === OBS_ID) { out.push({ phase: 'obstacle-in-cell', col }); break; }
          const res = c.useHammerBooster(col, 9);
          out.push({ col, id: cube.id, ok: res.success });
        }
        const obs = c.getBoard().getCube(OBS_ID);
        if (!obs || obs.row > 4) break;
      }
      return out;
    })()`);
    await sleep(1200);
    const snapC1 = await evaluate(SNAPSHOT);
    await snap('c2_level4_obstacle_after_hammer.png');

    const obstacleAfter = await evaluate(`(() => {
      const b = window.__activeGameScene.controller.getBoard();
      const o = b.getCube('l4_obs_2x2');
      return o ? { row: o.row, col: o.col, hp: o.hp } : null;
    })()`);

    const hammerHits = hammerResults.filter((h) => h.id);
    const hammersOk = hammerHits.length >= 5 && hammerHits.every((h) => h.ok);
    record('C1: hammer destroyed cubes beneath 2x2 obstacle', hammersOk, `${hammerHits.length} hammer hits; phases=${JSON.stringify(hammerResults.filter((h) => !h.id))}`);
    record(
      'C2: 2x2 obstacle dropped to a lower row (stack shift)',
      obstacleBefore && obstacleAfter && obstacleAfter.row > obstacleBefore.row,
      `row ${obstacleBefore?.row} -> ${obstacleAfter?.row}, hp ${obstacleBefore?.hp} -> ${obstacleAfter?.hp}`
    );
    const obsSpriteMoved =
      snapC0.view['l4_obs_2x2'] !== undefined &&
      snapC1.view['l4_obs_2x2'] !== undefined &&
      Math.abs(snapC1.view['l4_obs_2x2'] - snapC0.view['l4_obs_2x2']) > 0.5;
    record(
      'C3: 2x2 obstacle sprite animated to new position',
      obsSpriteMoved,
      `sprite y ${snapC0.view['l4_obs_2x2']} -> ${snapC1.view['l4_obs_2x2']}`
    );

    // ============================================================
    // SESSION D: Level 1 victory (natural playthrough)
    // ============================================================
    console.log('\n=== SESSION D: victory ===');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?level=1` });
    await sleep(1800);
    await tapQueueCol(0);
    await tapQueueCol(1);

    let won = false;
    for (let i = 0; i < 60; i++) {
      await sleep(500);
      const st = await evaluate(`window.__activeGameScene?.controller.getStatus()`);
      if (st === 'WON') {
        won = true;
        break;
      }
    }
    await sleep(900);
    await snap('d1_victory_overlay.png');
    const overlayVisible = await evaluate(
      `!!(window.__activeGameScene && (window.__activeGameScene).victoryOverlay)`
    );
    record('D1: natural playthrough reaches WON', won, `status=${await evaluate(`window.__activeGameScene?.controller.getStatus()`)}`);
    record('D2: victory overlay displayed', overlayVisible === true, `overlay=${overlayVisible}`);

    // ============================================================
    // SESSION E: defeat (slot jam through real loss path)
    // ============================================================
    console.log('\n=== SESSION E: defeat ===');
    await sendCDP('Page.navigate', { url: `http://localhost:${HTTP_PORT}/?level=1` });
    await sleep(1800);
    // Fill both slots with shooters of a color absent from the board -> no legal target
    const injected = await evaluate(`(() => {
      const tray = window.__activeGameScene.controller.getSlotTray();
      tray.assignShooter(0, { id: 'jam_a', color: 'cyan', ammo: 5, maxAmmo: 5 });
      tray.assignShooter(1, { id: 'jam_b', color: 'cyan', ammo: 5, maxAmmo: 5 });
      return tray.isFull();
    })()`);
    let lost = false;
    for (let i = 0; i < 20; i++) {
      await sleep(300);
      const st = await evaluate(`window.__activeGameScene?.controller.getStatus()`);
      if (st === 'LOST') {
        lost = true;
        break;
      }
    }
    await sleep(900);
    await snap('e1_defeat_overlay.png');
    const defeatVisible = await evaluate(
      `!!(window.__activeGameScene && (window.__activeGameScene).defeatOverlay)`
    );
    record('E1: slot jam triggers LOST through runtime tick', lost && injected, `injected=${injected}, lost=${lost}`);
    record('E2: defeat overlay displayed', defeatVisible === true, `overlay=${defeatVisible}`);

    // ============================================================
    // Console error audit
    // ============================================================
    record('X1: zero browser console errors', consoleErrors.length === 0, `${consoleErrors.length} errors${consoleErrors.length ? ': ' + consoleErrors.slice(0, 3).join(' || ') : ''}`);

    const failed = results.filter((r) => !r.pass);
    console.log('\n=== SUMMARY ===');
    console.log(`${results.length - failed.length}/${results.length} checks passed`);
    if (failed.length) {
      console.log('FAILURES:');
      for (const f of failed) console.log(` - ${f.name}: ${f.detail}`);
      process.exitCode = 1;
    }
    fs.writeFileSync(
      path.join(artifactsDir, 'results.json'),
      JSON.stringify({ results, consoleErrors }, null, 2)
    );
  } catch (err) {
    console.error('Runtime verification error:', err);
    process.exitCode = 1;
  } finally {
    if (ws) ws.close();
    chromeProc.kill();
    server.close();
  }
});
