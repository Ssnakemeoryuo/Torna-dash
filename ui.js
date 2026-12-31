import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js";
import { PALETTE, buildGeometry } from "./shapes.js";

// Level editor menus, block palette, HUD and browser behaviour.
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const button = (label, onClick, className = "") => {
  const b = el("button", "ed-btn " + className, label);
  b.type = "button";
  b.addEventListener("click", () => { onClick(); b.blur(); });
  return b;
};
const row = (columns, ...children) => {
  const node = el("div", "ed-row");
  node.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
  node.append(...children);
  return node;
};
const heading = (text) => el("div", "ed-heading", text);
const capital = (word) => word[0].toUpperCase() + word.slice(1);

// A side panel with a large tab that slides it completely off screen.
function drawer(side) {
  const wrap = el("div", "ed-drawer ed-" + side);
  const panel = el("div", "ed-panel");
  const tab = el("button", "ed-tab", side === "left" ? "‹" : "›");
  tab.type = "button";
  tab.title = "Show or hide menu";
  tab.addEventListener("click", () => {
    const closed = wrap.classList.toggle("closed");
    tab.textContent = closed === (side === "left") ? "›" : "‹";
    tab.blur();
  });
  wrap.append(panel, tab);
  return { wrap, panel };
}

let icons = null;
function paletteIcons() {
  if (icons) return icons;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(96, 72);
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
  const light = new THREE.DirectionalLight(0xffffff, 1.8);
  light.position.set(5, 7, 3);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(30, 96 / 72, 0.1, 200);
  icons = {};
  for (const item of PALETTE) {
    const mesh = new THREE.Mesh(buildGeometry(item.shape, item.w, item.h, item.d), new THREE.MeshStandardMaterial({ color: 0xc8ccd4 }));
    scene.add(mesh);
    mesh.geometry.computeBoundingSphere();
    camera.position.set(1, 0.7, 0.8).normalize().multiplyScalar(mesh.geometry.boundingSphere.radius * 3.6);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    icons[item.id] = renderer.domElement.toDataURL();
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return icons;
}

export const editorUI = {
  editorBlockType: "block",
  editorPlacementRotation: 0,

  blockType() {
    return PALETTE.find((item) => item.id === this.editorBlockType) || PALETTE[0];
  },

  selectBlockType(id) {
    this.editorBlockType = id;
    this.setEditorMode("place");
    this.ensureEditorPreview(true);
  },

  rotatePlacement() {
    this.editorPlacementRotation = (this.editorPlacementRotation + Math.PI / 2) % (Math.PI * 2);
    this.ensureEditorPreview(true);
    this.updateEditorPalettePreview();
  },

  setEditorMode(mode) {
    this.editorMode = mode;
    if (mode !== "place") this.removeEditorPreview();
    else this.ensureEditorPreview();
    this.updateEditorSelectionHelper();
    this.editorUpdateModeButtons();
    this.updateEditorStatus();
  },

  createEditorUI() {
    const ui = el("div");
    ui.id = "threeLevelEditorUI";

    // ----- Left: tools and inspector -----
    const left = drawer("left");
    const panel = left.panel;
    panel.appendChild(el("div", "ed-title", "Level Editor"));

    this.editorModeButtons = {};
    const modes = ["select", "place", "scale", "rotate"].map((mode, i) => {
      const b = button(capital(mode), () => this.setEditorMode(mode));
      b.title = `Key ${i + 1}`;
      return (this.editorModeButtons[mode] = b);
    });
    panel.append(
      row(4, ...modes),
      row(3,
        button("Undo", () => this.editorUndo()),
        button("Redo", () => this.editorRedo()),
        button("Controls", () => this.toggleEditorKeybinds())),
      row(2,
        button("▶ Play", () => this.playEditorLevel(), "primary"),
        button("Fullscreen", () => this.goFullscreen())),
      row(4,
        button("New", () => { if (!this.editorObjects.length || confirm("Start a new level? Unsaved work is lost.")) this.enterLevelEditor({ newLevel: true }); }),
        button("Import", () => this.editorImportFileInput?.click()),
        button("Export", () => this.exportEditorLevel()),
        button("Exit", () => this.exitLevelEditor())));

    panel.appendChild(heading("Level name"));
    const name = el("input", "ed-input");
    name.type = "text";
    name.value = this.editorLevelName || "Untitled Level";
    name.addEventListener("change", () => {
      this.editorLevelName = name.value.trim() || "Untitled Level";
      this.editorRecordHistory("Rename level");
    });
    this.editorLevelNameField = name;
    panel.appendChild(name);

    const field = (label, value, step, onChange) => {
      const wrap = el("label", "ed-field");
      const input = el("input", "ed-input");
      input.type = "number";
      input.step = step;
      input.value = value;
      input.addEventListener("change", () => onChange(Number(input.value)));
      wrap.append(el("span", "", label), input);
      return { wrap, input };
    };

    panel.appendChild(heading("Selected block"));
    this.editorFields = {};
    const fields = [["x", "X", 0.1], ["rx", "Rot X", 1], ["y", "Y", 0.1], ["ry", "Rot Y", 1], ["z", "Z", 0.1], ["rz", "Rot Z", 1], ["w", "Width", 0.1], ["h", "Height", 0.1], ["d", "Depth", 0.1]]
      .map(([key, label, step]) => {
        const f = field(label, 0, step, (value) => this.editorFieldChanged(key, value));
        this.editorFields[key] = f.input;
        return f.wrap;
      });
    panel.appendChild(row(2, ...fields));

    this.editorInspectorRoleButtons = {};
    panel.appendChild(row(3, ...["normal", "checkpoint", "goal"].map((role) =>
      (this.editorInspectorRoleButtons[role] = button(capital(role), () => this.setSelectedEditorRole(role))))));

    panel.appendChild(heading("Stretch one side"));
    this.editorDirectionalFields = {};
    panel.appendChild(row(2, ...["x+", "x-", "y+", "y-", "z+", "z-"].map((key) => {
      const f = field(key[1] + key[0].toUpperCase(), 0, 0.1, (value) => this.editorDirectionalScaleChanged(key, value));
      this.editorDirectionalFields[key] = f.input;
      return f.wrap;
    })));

    panel.appendChild(heading("View and snapping"));
    const check = (label, value, onChange) => {
      const wrap = el("label", "ed-check");
      const input = el("input");
      input.type = "checkbox";
      input.checked = value;
      input.addEventListener("change", () => { onChange(input.checked); input.blur(); });
      wrap.append(input, document.createTextNode(label));
      return wrap;
    };
    panel.append(
      check("Trigger labels", this.editorShowTriggers, (on) => { this.editorShowTriggers = on; this.updateAllEditorRoleVisuals(); }),
      check("Markers visible through blocks", this.editorShowMarkersThroughWalls, (on) => { this.editorShowMarkersThroughWalls = on; this.createEditorStartMarker(); this.updateAllEditorRoleVisuals(); }),
      check("Auto-align blocks", this.editorAutoAlign, (on) => (this.editorAutoAlign = on)),
      check("Snap to grid (Shift overrides)", this.editorSnapEnabled, (on) => (this.editorSnapEnabled = on)));
    const size = field("Grid size", this.editorGridSize, 1, (v) => { this.editorGridSize = Math.max(2, Math.round(v)); this.createEditorGrid(); });
    const step = field("Step", this.editorGridStep, 0.25, (v) => { this.editorGridStep = Math.max(0.25, v || 1); this.createEditorGrid(); });
    panel.appendChild(row(2, size.wrap, step.wrap));

    this.editorStartInfo = el("div", "ed-note");
    this.editorStatusElement = el("div", "ed-note ed-status");
    panel.append(this.editorStartInfo, this.editorStatusElement);

    const file = el("input");
    file.type = "file";
    file.accept = ".json,.txt";
    file.hidden = true;
    file.addEventListener("change", () => {
      const chosen = file.files?.[0];
      if (!chosen) return;
      chosen.text().then((text) => this.loadEditorData(JSON.parse(text)))
        .catch((error) => this.editorSetStatus("Import failed: " + error.message));
      file.value = "";
    });
    this.editorImportFileInput = file;
    panel.appendChild(file);

    // ----- Right: block menu -----
    const right = drawer("right");
    right.panel.appendChild(el("div", "ed-title", "Blocks"));
    const canvas = el("canvas", "ed-preview");
    canvas.width = 260;
    canvas.height = 150;
    this.editorPaletteCanvas = canvas;
    right.panel.appendChild(canvas);

    const images = paletteIcons();
    this.editorBlockButtons = {};
    right.panel.appendChild(row(2, ...PALETTE.map((item) => {
      const b = button("", () => this.selectBlockType(item.id), "ed-card");
      const image = el("img");
      image.src = images[item.id];
      image.alt = "";
      b.append(image, el("span", "", item.label));
      return (this.editorBlockButtons[item.id] = b);
    })));
    right.panel.appendChild(button("Rotate new block (R)", () => this.rotatePlacement()));

    right.panel.appendChild(heading("Block role"));
    this.editorRoleButtons = {};
    right.panel.appendChild(row(3, ...["normal", "checkpoint", "goal"].map((role) =>
      (this.editorRoleButtons[role] = button(capital(role), () => {
        this.editorPlacementRole = role;
        this.updateEditorRoleButtons();
        this.ensureEditorPreview(true);
      })))));

    right.panel.appendChild(heading("Gate direction"));
    this.editorPlacementSide = this.editorPlacementSide || "x";
    this.editorGateSideButtons = {};
    right.panel.appendChild(row(2, ...["x", "z"].map((side) =>
      (this.editorGateSideButtons[side] = button("Across " + side.toUpperCase(), () => {
        this.editorPlacementSide = side;
        this.updateEditorRoleButtons();
        this.ensureEditorPreview(true);
      })))));

    this.editorSelectedInfo = el("div", "ed-badge");
    ui.append(left.wrap, right.wrap, this.editorSelectedInfo);
    document.body.appendChild(ui);
    this.editorUI = ui;
    this.createEditorPalettePreview();
    this.editorUpdateModeButtons();
    this.updateEditorRoleButtons();
  },

  createEditorPalettePreview() {
    this.disposeEditorPalettePreview();
    const canvas = this.editorPaletteCanvas;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(260, 150, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const light = new THREE.DirectionalLight(0xffffff, 1.6);
    light.position.set(4, 6, 5);
    scene.add(light);
    const camera = new THREE.PerspectiveCamera(32, 260 / 150, 0.1, 200);
    const holder = new THREE.Group();
    scene.add(holder);
    this.editorPaletteRenderer = renderer;
    this.editorPaletteScene = scene;
    this.editorPaletteCamera = camera;
    this.editorPaletteHolder = holder;
    this.updateEditorPalettePreview();
    const animate = () => {
      if (this.editorPaletteRenderer !== renderer) return;
      this.editorPaletteHolder.rotation.y += 0.008;
      renderer.render(scene, camera);
      this._paletteRAF = requestAnimationFrame(animate);
    };
    animate();
  },

  updateEditorPalettePreview() {
    const holder = this.editorPaletteHolder;
    if (!holder || !this.editorPaletteCamera) return;
    holder.traverse((o) => { if (o !== holder) { o.geometry?.dispose?.(); o.material?.dispose?.(); } });
    holder.clear();
    const item = this.blockType();
    const mesh = new THREE.Mesh(buildGeometry(item.shape, item.w, item.h, item.d), this.createEditorMaterial(this.editorPlacementRole, false));
    holder.add(mesh);
    const radius = Math.hypot(item.w, item.h, item.d) / 2;
    this.editorPaletteCamera.position.set(0, 0.55, 1).normalize().multiplyScalar(radius * 3.3);
    this.editorPaletteCamera.lookAt(0, 0, 0);
  },

  updateEditorRoleButtons() {
    for (const [role, b] of Object.entries(this.editorRoleButtons || {})) b.classList.toggle("active", role === this.editorPlacementRole);
    for (const [side, b] of Object.entries(this.editorGateSideButtons || {})) b.classList.toggle("active", side === (this.editorPlacementSide || "x"));
    for (const [id, b] of Object.entries(this.editorBlockButtons || {})) b.classList.toggle("active", id === this.editorBlockType);
    this.updateEditorPalettePreview();
  },

  editorUpdateModeButtons() {
    for (const [mode, b] of Object.entries(this.editorModeButtons || {})) b.classList.toggle("active", mode === this.editorMode);
    this.updateEditorRoleButtons();
  },

  ensureEditorPreview(force = false) {
    if (this.editorMode !== "place" || (this.editorPreview && !force)) return;
    this.removeEditorPreview();
    const item = this.blockType(), role = this.editorPlacementRole;
    const mesh = new THREE.Mesh(buildGeometry(item.shape, item.w, item.h, item.d), this.createEditorMaterial(role, true));
    mesh.userData = { editorOnly: true, type: role, shape: item.shape, w: item.w, h: item.h, d: item.d, side: this.editorPlacementSide || "x" };
    mesh.rotation.y = this.editorPlacementRotation;
    if (role !== "normal") {
      const gate = this.createEditorTriggerVisual(mesh, role, true);
      if (gate) mesh.add(gate);
    }
    this.editorPreview = mesh;
    this.scene.add(mesh);
    this.updateEditorPreviewFromPointer();
  },

  createEditorStartMarker() {
    this.removeEditorStartMarker();
    const group = new THREE.Group();
    group.userData = { editorStart: true, editorOnly: true };
    // Transparent so it draws after the blocks, with a high renderOrder.
    const material = new THREE.MeshBasicMaterial({ color: 0x33ff66, transparent: true, opacity: 0.95, depthWrite: false, depthTest: !this.editorShowMarkersThroughWalls });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.1, 8, 24), material);
    ring.rotation.x = Math.PI / 2;
    const stem = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 4), material);
    stem.position.y = 0.7;
    ring.renderOrder = stem.renderOrder = 9990;
    group.add(ring, stem);
    group.position.set(this.editorStart.x, this.editorStart.y, this.editorStart.z);
    this.scene.add(group);
    this.editorStartMarker = group;
  },

  updateAllEditorRoleVisuals() {
    for (const block of this.editorObjects) this.updateEditorRoleVisual(block);
  },

  toggleEditorKeybinds() {
    if (this.editorKeybindModal) {
      this.editorKeybindModal.remove();
      this.editorKeybindModal = null;
      return;
    }
    const modal = el("div", "ed-modal");
    const card = el("div", "ed-panel");
    card.appendChild(el("div", "ed-title", "Editor controls"));
    for (const [title, text] of [
      ["Camera", "W A S D move · Space up · Ctrl down · Q / E also down / up · Shift faster · right-drag look · middle-drag pan · wheel zoom"],
      ["Modes", "1 Select · 2 Place · 3 Scale · 4 Rotate · Esc back to Select"],
      ["Blocks", "R rotate 90° (new block in Place mode) · Delete remove · Ctrl+D duplicate · Shift+G group"],
      ["Selection", "Ctrl-click add · Shift-click range · Ctrl+A all · Ctrl+Z undo · Ctrl+Y redo"],
      ["Nudge", "Arrows move · C / V down / up · hold X, Y or Z to limit to one axis · Shift+X/Y/Z locks that axis"],
      ["Ctrl shortcuts while flying", "While you hold right mouse, W or S, Ctrl only moves you down, so it never selects or duplicates by accident."],
      ["Ctrl+W", "Use Fullscreen (Chrome or Edge) to stop it closing the tab. Otherwise the browser asks before leaving."]
    ]) card.append(heading(title), el("div", "ed-note", text));
    card.appendChild(button("Close", () => this.toggleEditorKeybinds(), "primary"));
    modal.appendChild(card);
    document.body.appendChild(modal);
    this.editorKeybindModal = modal;
  },

  // ----- HUD -----
  createCheckpointHUD() {
    this.checkpointHUD?.remove();
    const hud = el("div");
    hud.id = "checkpointHUD";
    const level = el("div", "hud-level"), count = el("div", "hud-count"), speed = el("div", "hud-speed");
    hud.append(level, count, speed);
    const lunge = el("div", "hud-lunge", "LUNGE");
    document.body.append(hud, lunge);
    this.checkpointHUD = hud;
    this.hudParts = { level, count, speed, lunge };
  },

  updateCheckpointHUD() {
    if (!this.checkpointHUD) return;
    const playing = this.isPlaying() || this.isPaused();
    this.checkpointHUD.style.display = playing ? "block" : "none";
    document.getElementById("hud")?.classList.toggle("hidden", !playing);
    const { level, count, speed, lunge } = this.hudParts;
    level.textContent = this.activeLevelName || "Custom Level";
    count.textContent = `Checkpoints ${this.checkpointsCollected || 0} / ${this.totalCheckpoints || 0}`;
    speed.textContent = `${Math.round(Math.hypot(this.velocity.x, this.velocity.z))} m/s`;
    lunge.classList.toggle("show", playing && this.lungeTimer > 0);
  },

  // ----- Browser behaviour -----
  goFullscreen() {
    document.documentElement.requestFullscreen?.()
      .then(() => navigator.keyboard?.lock?.(["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ControlLeft", "ControlRight"]))
      .catch(() => {});
  },

  setupBrowserGuards() {
    // Browsers do not let a page block Ctrl+W, but it can ask before closing.
    window.addEventListener("beforeunload", (e) => {
      if (this.isMenu()) return;
      e.preventDefault();
      e.returnValue = "";
    });
    window.addEventListener("blur", () => { this.keys = {}; this.editorHeldTransformKeys = {}; });
    // Esc frees the mouse; treat that as pausing.
    let wasLocked = false;
    document.addEventListener("pointerlockchange", () => {
      if (!document.pointerLockElement && wasLocked && this.isPlaying()) this.pauseGame();
      wasLocked = !!document.pointerLockElement;
    });
  }
};
