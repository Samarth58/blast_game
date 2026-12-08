import { LEVELS } from '../src/levels/levelData';
import { StudioEditorState } from './editorState';
import { computeLevelComposition } from './levelComposition';
import { StudioPreviewSession } from './previewSession';

const COLOR_SWATCHES: Record<string, { bg: string; fg: string }> = {
  yellow: { bg: '#ffc531', fg: '#78350f' },
  blue: { bg: '#238ff5', fg: '#ffffff' },
  red: { bg: '#d8314a', fg: '#ffffff' },
  green: { bg: '#10b981', fg: '#ffffff' },
  purple: { bg: '#a855f7', fg: '#ffffff' },
  white: { bg: '#f2f4fa', fg: '#0f172a' },
  obstacle: { bg: '#3a3a40', fg: '#ffffff' },
};

const PALETTE_COLORS = ['blue', 'red', 'yellow', 'green', 'purple', 'white'];

export function mountStudio(): void {
  const state = new StudioEditorState();

  const leftEl = document.getElementById('left-sidebar')!;
  const centerEl = document.getElementById('center-stage')!;
  const previewEl = document.getElementById('preview-stage')!;
  const rightEl = document.getElementById('right-sidebar')!;
  const bottomEl = document.getElementById('bottom-panel')!;

  const btnNew = document.getElementById('btn-new') as HTMLButtonElement;
  const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
  const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement;
  const btnImport = document.getElementById('btn-import') as HTMLButtonElement;
  const btnExport = document.getElementById('btn-export') as HTMLButtonElement;
  const btnPreview = document.getElementById('btn-preview') as HTMLButtonElement;
  const btnPreviewRestart = document.getElementById('btn-preview-restart') as HTMLButtonElement;
  const btnPreviewExit = document.getElementById('btn-preview-exit') as HTMLButtonElement;
  const fileInput = document.getElementById('file-import') as HTMLInputElement;

  const previewSession = new StudioPreviewSession();
  let isPreviewing = false;

  const setPreviewUi = (active: boolean) => {
    isPreviewing = active;
    centerEl.style.display = active ? 'none' : 'flex';
    previewEl.style.display = active ? 'flex' : 'none';
    btnPreview.style.display = active ? 'none' : 'inline-block';
    btnPreviewRestart.style.display = active ? 'inline-block' : 'none';
    btnPreviewExit.style.display = active ? 'inline-block' : 'none';
  };

  const exitPreview = () => {
    previewSession.destroy();
    setPreviewUi(false);
    render();
  };

  const render = () => {
    btnUndo.disabled = !state.canUndo();
    btnRedo.disabled = !state.canRedo();
    renderLeft();
    renderCenter();
    renderRight();
    renderBottom();
  };

  const renderLeft = () => {
    leftEl.innerHTML = `
      <div class="section">
        <h3>Built-in Levels (${LEVELS.length})</h3>
        <div class="level-list" id="level-list"></div>
      </div>
      <div class="section">
        <h3>Tool</h3>
        <div class="palette-grid">
          <button data-tool="select" class="${state.tool.mode === 'select' ? 'active' : ''}">Select</button>
          <button data-tool="placeCube" class="${state.tool.mode === 'placeCube' ? 'active' : ''}">Place</button>
          <button data-tool="erase" class="${state.tool.mode === 'erase' ? 'active' : ''}">Erase</button>
        </div>
        <div class="palette-grid" id="color-palette"></div>
        <div class="field-row"><label>HP</label><input id="pal-hp" type="number" min="1" value="${state.tool.mode === 'placeCube' ? state.tool.hp : 1}" /></div>
        <div class="field-row"><label>Width</label><input id="pal-w" type="number" min="1" value="${state.tool.mode === 'placeCube' ? state.tool.width : 1}" /></div>
        <div class="field-row"><label>Height</label><input id="pal-h" type="number" min="1" value="${state.tool.mode === 'placeCube' ? state.tool.height : 1}" /></div>
        <div class="field-row"><label>Obstacle</label><input id="pal-obs" type="checkbox" ${state.tool.mode === 'placeCube' && state.tool.isObstacle ? 'checked' : ''} /></div>
        <div class="field-row"><label>Has Key</label><input id="pal-key" type="checkbox" ${state.tool.mode === 'placeCube' && state.tool.hasKey ? 'checked' : ''} /></div>
      </div>
    `;

    const listEl = leftEl.querySelector('#level-list')!;
    LEVELS.forEach((lvl) => {
      const btn = document.createElement('button');
      btn.className = `level-item ${state.level.id === lvl.id ? 'active' : ''}`;
      btn.textContent = `${lvl.id}. ${lvl.name}`;
      btn.onclick = () => {
        state.loadBuiltIn(lvl.id);
        btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
      };
      listEl.appendChild(btn);
    });

    leftEl.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
      btn.onclick = () => {
        const mode = btn.dataset.tool as 'select' | 'placeCube' | 'erase';
        if (mode === 'placeCube' && state.tool.mode !== 'placeCube') {
          state.tool = { mode: 'placeCube', color: 'blue', hp: 1, width: 1, height: 1, isObstacle: false, hasKey: false };
        } else if (mode === 'select') {
          state.tool = { mode: 'select' };
        } else if (mode === 'erase') {
          state.tool = { mode: 'erase' };
        }
        btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
      };
    });

    const palEl = leftEl.querySelector('#color-palette')!;
    PALETTE_COLORS.forEach((c) => {
      const sw = COLOR_SWATCHES[c];
      const btn = document.createElement('button');
      btn.textContent = c;
      btn.style.background = sw.bg;
      btn.style.color = sw.fg;
      if (state.tool.mode === 'placeCube' && state.tool.color === c) {
        btn.style.outline = '2px solid #0f172a';
      }
      btn.onclick = () => {
        if (state.tool.mode !== 'placeCube') {
          state.tool = { mode: 'placeCube', color: c, hp: 1, width: 1, height: 1, isObstacle: false, hasKey: false };
        } else {
          state.tool.color = c;
        }
        btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
      };
      palEl.appendChild(btn);
    });

    const bindPalInput = (id: string, onChange: (el: HTMLInputElement) => void) => {
      const el = leftEl.querySelector<HTMLInputElement>(id);
      if (el) {
        el.onchange = () => {
          if (state.tool.mode === 'placeCube') {
            onChange(el);
          }
        };
      }
    };
    bindPalInput('#pal-hp', (el) => { if (state.tool.mode === 'placeCube') state.tool.hp = Math.max(1, Number(el.value) || 1); });
    bindPalInput('#pal-w', (el) => { if (state.tool.mode === 'placeCube') state.tool.width = Math.max(1, Number(el.value) || 1); });
    bindPalInput('#pal-h', (el) => { if (state.tool.mode === 'placeCube') state.tool.height = Math.max(1, Number(el.value) || 1); });
    bindPalInput('#pal-obs', (el) => { if (state.tool.mode === 'placeCube') state.tool.isObstacle = el.checked; });
    bindPalInput('#pal-key', (el) => { if (state.tool.mode === 'placeCube') state.tool.hasKey = el.checked; });
  };

  const renderCenter = () => {
    const { columns, rows } = state.level.board;
    centerEl.innerHTML = `
      <div class="board-card">
        <h3>Board (${columns} × ${rows}) — ${state.level.board.cubes.length} cubes</h3>
        <div class="board-grid" id="board-grid" style="grid-template-columns: repeat(${columns}, 42px);"></div>
      </div>
      <div class="queue-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h3 style="margin:0;">Shooter Queue (${state.level.queue.columns.length} cols, depth ${state.level.queue.stackDepth})</h3>
          <button id="btn-add-qcol">+ Add Column</button>
        </div>
        <div class="queue-columns" id="queue-columns"></div>
      </div>
    `;

    const gridEl = centerEl.querySelector('#board-grid')!;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const cell = document.createElement('div');
        cell.className = 'board-cell';
        const cube = state.findCubeAt(c, r);
        if (cube) {
          const sw = cube.isObstacle ? COLOR_SWATCHES.obstacle : (COLOR_SWATCHES[cube.color] ?? { bg: '#cbd5e1', fg: '#0f172a' });
          cell.style.background = sw.bg;
          cell.style.color = sw.fg;
          const isOrigin = cube.col === c && cube.row === r;
          cell.textContent = isOrigin ? `${cube.hp}${cube.hasKey ? 'K' : ''}` : '·';
          if (state.selection?.kind === 'cube' && state.selection.id === cube.id) {
            cell.classList.add('selected');
          }
        }
        cell.onclick = () => {
          if (state.tool.mode === 'erase') {
            if (cube) state.removeCube(cube.id);
          } else if (state.tool.mode === 'placeCube') {
            if (cube) {
              state.selection = { kind: 'cube', id: cube.id };
            } else {
              state.placeCube({
                color: state.tool.color,
                hp: state.tool.hp,
                maxHp: state.tool.hp,
                col: c,
                row: r,
                width: state.tool.width,
                height: state.tool.height,
                ...(state.tool.isObstacle ? { isObstacle: true } : {}),
                ...(state.tool.hasKey ? { hasKey: true } : {}),
              });
            }
          } else if (cube) {
            state.selection = { kind: 'cube', id: cube.id };
          } else {
            state.selection = null;
          }
          btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
        };
        gridEl.appendChild(cell);
      }
    }

    centerEl.querySelector<HTMLButtonElement>('#btn-add-qcol')!.onclick = () => {
      state.addQueueColumn();
      btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
    };

    const qColsEl = centerEl.querySelector('#queue-columns')!;
    state.level.queue.columns.forEach((colDef, colIdx) => {
      const colEl = document.createElement('div');
      colEl.className = 'queue-col';
      colEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;">
          <span>Col ${colIdx + 1}${colDef.isLocked ? ` [Lock:${colDef.requiredKeys ?? 0}]` : ''}</span>
          <button data-sel-col="${colIdx}" style="padding:1px 5px;font-size:10px;">Edit</button>
        </div>
      `;
      colEl.querySelector<HTMLButtonElement>(`[data-sel-col="${colIdx}"]`)!.onclick = () => {
        state.selection = { kind: 'queueColumn', col: colIdx };
        btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
      };

      colDef.shooters.forEach((s, sIdx) => {
        const sw = COLOR_SWATCHES[s.color] ?? { bg: '#cbd5e1', fg: '#0f172a' };
        const chip = document.createElement('div');
        chip.className = 'shooter-chip';
        chip.style.background = sw.bg;
        chip.style.color = sw.fg;
        chip.innerHTML = `<span>${s.isMystery ? '?' : s.color}</span><span>${s.ammo}/${s.maxAmmo}</span>`;
        chip.onclick = () => {
          state.selection = { kind: 'shooter', col: colIdx, index: sIdx };
          btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
        };
        colEl.appendChild(chip);
      });

      const addBtn = document.createElement('button');
      addBtn.textContent = '+ Shooter';
      addBtn.style.width = '100%';
      addBtn.style.marginTop = '6px';
      addBtn.style.fontSize = '11px';
      addBtn.onclick = () => {
        state.addShooter(colIdx, { color: 'blue', ammo: 5, maxAmmo: 5 });
        btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
      };
      colEl.appendChild(addBtn);
      qColsEl.appendChild(colEl);
    });
  };

  const renderRight = () => {
    const sel = state.selection;
    let selectionHtml = '<p style="color:var(--text-muted);font-size:12px;">Select a cube, shooter, or queue column.</p>';

    if (sel?.kind === 'cube') {
      const cube = state.level.board.cubes.find((c) => c.id === sel.id);
      if (cube) {
        selectionHtml = `
          <h3>Cube: ${cube.id}</h3>
          <div class="field-row"><label>Color</label><input id="insp-color" value="${cube.color}" /></div>
          <div class="field-row"><label>HP</label><input id="insp-hp" type="number" value="${cube.hp}" /></div>
          <div class="field-row"><label>Max HP</label><input id="insp-maxhp" type="number" value="${cube.maxHp}" /></div>
          <div class="field-row"><label>Col</label><input id="insp-col" type="number" value="${cube.col}" /></div>
          <div class="field-row"><label>Row</label><input id="insp-row" type="number" value="${cube.row}" /></div>
          <div class="field-row"><label>Width</label><input id="insp-w" type="number" min="1" value="${cube.width ?? 1}" /></div>
          <div class="field-row"><label>Height</label><input id="insp-h" type="number" min="1" value="${cube.height ?? 1}" /></div>
          <div class="field-row"><label>Obstacle</label><input id="insp-obs" type="checkbox" ${cube.isObstacle ? 'checked' : ''} /></div>
          <div class="field-row"><label>Has Key</label><input id="insp-key" type="checkbox" ${cube.hasKey ? 'checked' : ''} /></div>
          <button id="insp-del-cube" class="danger" style="width:100%;margin-top:6px;">Delete Cube</button>
        `;
      }
    } else if (sel?.kind === 'shooter') {
      const shooter = state.level.queue.columns[sel.col]?.shooters[sel.index];
      if (shooter) {
        selectionHtml = `
          <h3>Shooter: ${shooter.id}</h3>
          <div class="field-row"><label>Color</label><input id="insp-s-color" value="${shooter.color}" /></div>
          <div class="field-row"><label>Ammo</label><input id="insp-s-ammo" type="number" value="${shooter.ammo}" /></div>
          <div class="field-row"><label>Max Ammo</label><input id="insp-s-maxammo" type="number" value="${shooter.maxAmmo}" /></div>
          <div class="field-row"><label>Mystery</label><input id="insp-s-myst" type="checkbox" ${shooter.isMystery ? 'checked' : ''} /></div>
          <button id="insp-del-shooter" class="danger" style="width:100%;margin-top:6px;">Delete Shooter</button>
        `;
      }
    } else if (sel?.kind === 'queueColumn') {
      const qCol = state.level.queue.columns[sel.col];
      if (qCol) {
        selectionHtml = `
          <h3>Queue Column ${sel.col + 1}</h3>
          <div class="field-row"><label>Locked</label><input id="insp-qc-lock" type="checkbox" ${qCol.isLocked ? 'checked' : ''} /></div>
          <div class="field-row"><label>Req. Keys</label><input id="insp-qc-keys" type="number" min="0" value="${qCol.requiredKeys ?? 0}" /></div>
          <button id="insp-del-qcol" class="danger" style="width:100%;margin-top:6px;">Remove Column</button>
        `;
      }
    }

    const comp = computeLevelComposition(state.level);
    const colorDistHtml = Object.entries(comp.colorDistribution)
      .map(([color, count]) => `<span class="comp-chip" style="border-left:4px solid ${(COLOR_SWATCHES[color]?.bg ?? '#64748b')};">${color}: ${count}</span>`)
      .join('');

    rightEl.innerHTML = `
      <div class="section">
        <h3>Level &amp; Board</h3>
        <div class="field-row"><label>ID</label><input id="meta-id" type="number" value="${state.level.id}" /></div>
        <div class="field-row"><label>Name</label><input id="meta-name" value="${state.level.name}" /></div>
        <div class="field-row"><label>Columns</label><input id="meta-cols" type="number" min="1" value="${state.level.board.columns}" /></div>
        <div class="field-row"><label>Rows</label><input id="meta-rows" type="number" min="1" value="${state.level.board.rows}" /></div>
        <div class="field-row"><label>Stack Depth</label><input id="meta-qdepth" type="number" min="1" value="${state.level.queue.stackDepth}" /></div>
      </div>
      <div class="section" id="level-composition">
        <h3>Level Composition</h3>
        <div class="comp-grid">
          <div class="comp-stat"><span>Total Pieces</span><strong>${comp.totalPieces}</strong></div>
          <div class="comp-stat"><span>Initial Board</span><strong>${comp.initialBoardPieces}</strong></div>
          <div class="comp-stat"><span>Incoming</span><strong>${comp.incomingPieces}</strong></div>
          <div class="comp-stat"><span>Incoming Rows</span><strong>${comp.incomingRows}</strong></div>
          <div class="comp-stat"><span>Obstacles</span><strong>${comp.obstaclePieces}</strong></div>
          <div class="comp-stat"><span>Multi-HP</span><strong>${comp.multiHpPieces}</strong></div>
          <div class="comp-stat"><span>Key Pieces</span><strong>${comp.keyPieces}</strong></div>
          <div class="comp-stat"><span>Total HP / Ammo</span><strong>${comp.totalHp} / ${comp.totalShooterAmmo}</strong></div>
        </div>
        <div class="comp-colors">${colorDistHtml || '<span style="color:var(--text-muted);font-size:11px;">No pieces yet</span>'}</div>
        <details class="comp-gen">
          <summary>Generate Starting Arrangement</summary>
          <div class="field-row"><label>Total Target</label><input id="gen-total" type="number" min="1" value="${Math.max(comp.totalPieces, state.level.board.columns * state.level.board.rows)}" /></div>
          <div class="field-row"><label>Colors</label><input id="gen-colors" value="${Object.keys(comp.colorDistribution).length > 0 ? Object.keys(comp.colorDistribution).join(',') : 'blue,red,yellow,green,purple'}" /></div>
          <div class="field-row"><label>Obstacles</label><input id="gen-obs" type="number" min="0" value="${comp.obstaclePieces}" /></div>
          <div class="field-row"><label>Multi-HP</label><input id="gen-mhp" type="number" min="0" value="${comp.multiHpPieces}" /></div>
          <div class="field-row"><label>Keys</label><input id="gen-keys" type="number" min="0" value="${comp.keyPieces}" /></div>
          <button id="btn-gen-comp" style="width:100%;margin-top:6px;">Generate Arrangement</button>
        </details>
      </div>
      <div class="section" id="inspector-selection">${selectionHtml}</div>
    `;

    rightEl.querySelector<HTMLButtonElement>('#btn-gen-comp')!.onclick = () => {
      const totalPieceTarget = Number(rightEl.querySelector<HTMLInputElement>('#gen-total')!.value) || 36;
      const colors = rightEl
        .querySelector<HTMLInputElement>('#gen-colors')!
        .value.split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const obstacleCount = Number(rightEl.querySelector<HTMLInputElement>('#gen-obs')!.value) || 0;
      const multiHpCount = Number(rightEl.querySelector<HTMLInputElement>('#gen-mhp')!.value) || 0;
      const keyCount = Number(rightEl.querySelector<HTMLInputElement>('#gen-keys')!.value) || 0;
      state.applyGeneratedComposition({ totalPieceTarget, colors, obstacleCount, multiHpCount, keyCount });
      render();
    };

    rightEl.querySelector<HTMLInputElement>('#meta-id')!.onchange = (e) => {
      state.updateMetadata({ id: Number((e.target as HTMLInputElement).value) || 1 });
      btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
    };
    rightEl.querySelector<HTMLInputElement>('#meta-name')!.onchange = (e) => {
      state.updateMetadata({ name: (e.target as HTMLInputElement).value });
      btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
    };
    rightEl.querySelector<HTMLInputElement>('#meta-cols')!.onchange = (e) => {
      state.setBoardDimensions(Number((e.target as HTMLInputElement).value), state.level.board.rows);
      btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
    };
    rightEl.querySelector<HTMLInputElement>('#meta-rows')!.onchange = (e) => {
      state.setBoardDimensions(state.level.board.columns, Number((e.target as HTMLInputElement).value));
      btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
    };
    rightEl.querySelector<HTMLInputElement>('#meta-qdepth')!.onchange = (e) => {
      state.setQueueDimensions(state.level.queue.columnCount, Number((e.target as HTMLInputElement).value));
      btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
    };

    if (sel?.kind === 'cube') {
      const bind = (id: string, fn: (el: HTMLInputElement) => void) => {
        const el = rightEl.querySelector<HTMLInputElement>(id);
        if (el) el.onchange = () => { fn(el); render(); };
      };
      bind('#insp-color', (el) => state.updateCube(sel.id, { color: el.value }));
      bind('#insp-hp', (el) => state.updateCube(sel.id, { hp: Number(el.value) }));
      bind('#insp-maxhp', (el) => state.updateCube(sel.id, { maxHp: Number(el.value) }));
      bind('#insp-col', (el) => state.updateCube(sel.id, { col: Number(el.value) }));
      bind('#insp-row', (el) => state.updateCube(sel.id, { row: Number(el.value) }));
      bind('#insp-w', (el) => state.updateCube(sel.id, { width: Math.max(1, Number(el.value)) }));
      bind('#insp-h', (el) => state.updateCube(sel.id, { height: Math.max(1, Number(el.value)) }));
      bind('#insp-obs', (el) => state.updateCube(sel.id, { isObstacle: el.checked }));
      bind('#insp-key', (el) => state.updateCube(sel.id, { hasKey: el.checked }));
      const del = rightEl.querySelector<HTMLButtonElement>('#insp-del-cube');
      if (del) del.onclick = () => { state.removeCube(sel.id); render(); };
    } else if (sel?.kind === 'shooter') {
      const bind = (id: string, fn: (el: HTMLInputElement) => void) => {
        const el = rightEl.querySelector<HTMLInputElement>(id);
        if (el) el.onchange = () => { fn(el); render(); };
      };
      bind('#insp-s-color', (el) => state.updateShooter(sel.col, sel.index, { color: el.value }));
      bind('#insp-s-ammo', (el) => state.updateShooter(sel.col, sel.index, { ammo: Number(el.value) }));
      bind('#insp-s-maxammo', (el) => state.updateShooter(sel.col, sel.index, { maxAmmo: Number(el.value) }));
      bind('#insp-s-myst', (el) => state.updateShooter(sel.col, sel.index, { isMystery: el.checked }));
      const del = rightEl.querySelector<HTMLButtonElement>('#insp-del-shooter');
      if (del) del.onclick = () => { state.removeShooter(sel.col, sel.index); render(); };
    } else if (sel?.kind === 'queueColumn') {
      const lockEl = rightEl.querySelector<HTMLInputElement>('#insp-qc-lock');
      const keysEl = rightEl.querySelector<HTMLInputElement>('#insp-qc-keys');
      const delEl = rightEl.querySelector<HTMLButtonElement>('#insp-del-qcol');
      if (lockEl) lockEl.onchange = () => { state.updateQueueColumn(sel.col, { isLocked: lockEl.checked }); render(); };
      if (keysEl) keysEl.onchange = () => { state.updateQueueColumn(sel.col, { requiredKeys: Number(keysEl.value) }); render(); };
      if (delEl) delEl.onclick = () => { state.removeQueueColumn(sel.col); render(); };
    }
  };

  const renderBottom = () => {
    const { valid, errors, warnings } = state.validation;
    bottomEl.innerHTML = `
      <h3>Validation — ${valid ? 'Valid' : `${errors.length} Error(s)`}, ${warnings.length} Warning(s)</h3>
      <div class="issue-list">
        ${errors.map((e) => `<div class="issue error">[ERROR] ${e.code}: ${e.message}</div>`).join('')}
        ${warnings.map((w) => `<div class="issue warning">[WARN] ${w.code}: ${w.message}</div>`).join('')}
        ${errors.length === 0 && warnings.length === 0 ? '<div class="issue ok">No structural errors or warnings.</div>' : ''}
      </div>
    `;
  };

  btnNew.onclick = () => { state.newLevel(); render(); };
  btnUndo.onclick = () => { state.undo(); render(); };
  btnRedo.onclick = () => { state.redo(); render(); };
  btnImport.onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = state.importJson(text);
    if (!res.level) {
      alert(`Import failed:\n${res.validation.errors.map((e) => e.message).join('\n')}`);
    }
    fileInput.value = '';
    btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
  };
  btnExport.onclick = () => {
    const res = state.exportJson(true);
    if (!res.json) {
      alert(`Cannot export invalid level:\n${res.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    const blob = new Blob([res.json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `level_${state.level.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  btnPreview.onclick = async () => {
    if (!state.validation.valid) {
      alert(`Fix validation errors before previewing:\n${state.validation.errors.map((e) => e.message).join('\n')}`);
      return;
    }
    setPreviewUi(true);
    try {
      await previewSession.start(previewEl, state.level, exitPreview);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
      exitPreview();
    }
  };
  btnPreviewRestart.onclick = () => {
    if (isPreviewing) {
      previewSession.restart(state.level);
    }
  };
  btnPreviewExit.onclick = () => exitPreview();

  render();
}

if (typeof document !== 'undefined') {
  mountStudio();
}
