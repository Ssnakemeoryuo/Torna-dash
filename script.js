// ==============================
// IMPORTS
// ==============================

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js";

// ==============================
// GAME
// ==============================

const Game = {

  goalCounterMesh: null,
  goalCounterCtx: null,
  goalCounterCanvas: null,
  currentLevelIndex: 0,
  invertX: false,
  invertY: false,

  // ==============================
  // WALL MOVEMENT
  // ==============================

  wallRunTimer: 0,
  wallRunUpSpeed: 10,
  wallRunDuration: 2,
  wallRunSpeed: 15,
  
  // States
  isWallRunning: false,
  isWallSliding: false,
  isWallClinging: false,

  // Slide / cling speeds
  wallSlideSpeed: 4,
  wallClingSpeed: 1,

  wallRunDrain: 30,     // per second
  wallClingDrain: 10,   // per second
  wallSlideDrain: 4,    // per second
  wallJumpDrainTimer: 0,

  settingsOrigin: "MAIN", // or "PAUSE"
  state: "MENU",
  
  // Core
  scene: null,
  camera: null,
  renderer: null,
  clock: null,

  wallNormal: new THREE.Vector3(),
  
  // Player
  player: null,
  velocity: new THREE.Vector3(),
  moveDirection: new THREE.Vector3(),
  playerRadius: 0.5,
  playerHeight: 2,
  playerWidth: 0.5,
  isSprinting: false,
  toggleSprintEnabled: true,

  // Player movement physics
  moveVelocity: new THREE.Vector3(),
  acceleration: 14,
  airAcceleration: 7,
  friction: 6,
  airFriction: 3,
  maxSpeed: 9,

  wallJumpForce: 14,
  wallJumpSideForce: 16,

  // Wall stamina cooldown
  wallJumpLockTimer: 0,
  wallJumpCooldown: 0,
  wallJumpCooldownTime: 0.12,
  wallJumpPushOut: 0.08,

  // Wall-jump stamina drains smoothly instead of taking one chunk.
  wallJumpStaminaTimer: 0,
  wallJumpStaminaDuration: 0.5,
  wallJumpDrainRate: 40, // 20 stamina over 0.5 seconds

  // While this timer is active, wall-cling/run/slide cannot also drain stamina.
  wallJumpMovementLockTimer: 0,

  isTouchingWall: false,

  wallCooldown: 0,
  wallCooldownTime: 0.15,
  
  // Player movement
  coyoteTime: 0.3,
  coyoteTimer: 0,

  jumpBufferTime: 0.3,
  jumpBufferTimer: 0,

  jumpPressed: false,
  jumpHeld: false,

  jumpStrength: 11,
  jumpCutMultiplier: 0.5,
  jumpStartTime: 0,
  jumpSnapshotTime: 0,
  
  // Checkpoint stuff
  lastCheckpoint: null,
  checkpointCollected: false,
  levelStartTriggerGrace: 0,

  cameraTargetPosition: new THREE.Vector3(),
  cameraLookTarget: new THREE.Vector3(),

  cameraDistance: 6,
  cameraHeight: 2.5,

  cameraSmoothness: 10,

  cameraShake: 0,

  // ==============================
  // LEVEL EDITOR
  // ==============================
  editorObjects: [],
  editorGrid: null,
  editorGridVisible: true,
  editorGridSize: 40,
  editorGridStep: 1,
  editorSnapEnabled: true,
  editorSelected: null,
  editorSelectedObjects: [],
  editorSelectionAnchor: null,
  editorSelectionFrame: null,
  editorSelectionHandles: [],
  editorSelectionHandleGroup: null,
  editorStartSelected: false,
  editorPreview: null,
  editorPalettePreview: null,
  editorPaletteRenderer: null,
  editorPaletteScene: null,
  editorPaletteCamera: null,
  editorPaletteAnimation: 0,
  editorPlacementRole: "normal",
  editorMode: "select",
  editorCameraTarget: new THREE.Vector3(0, 0, 0),
  editorCameraDistance: 24,
  editorCameraYaw: Math.PI * 0.75,
  editorCameraPitch: 0.65,
  editorOrbiting: false,
  editorPanning: false,
  editorPointerX: 0,
  editorPointerY: 0,
  editorRaycaster: new THREE.Raycaster(),
  editorPointer: new THREE.Vector2(),
  editorShowTriggers: true,
  editorShowMarkersThroughWalls: true,
  editorAutoAlign: true,
  editorDirectionalScaleValues: {},
  editorGroups: {},
  editorNextGroupId: 1,
  editorStart: { x: 0, y: 2, z: 0 },
  editorStartMarker: null,
  editorLevelName: "New Level",
  editorUI: null,
  editorStatusElement: null,
  editorInitialized: false,
  editorCameraFov: 60,
  editorHistory: [],
  editorHistoryIndex: -1,
  editorHistoryApplying: false,
  editorHistoryPending: false,
  editorHeldTransformKeys: {},
  editorTransformChanged: false,
  editorAxis: "y",
  editorDrag: null,
  editorAxisConstraintRay: null,
  editorLockedAxis: null,
  editorAxisLockGuide: null,
  editorShiftHeld: false,
  editorKeybindModal: null,
  editorSavedBeforePlay: null,
  editorReturnState: null,

  isEditor() {
    return this.state === "EDITOR";
  },
  
  isMenu() {
    return this.state === "MENU";
  },

  isPlaying() {
    return this.state === "PLAYING";
  },

  isPaused() {
    return this.state === "PAUSED";
  },

  // =========================
  // START GAME
  // =========================
  startGame() {
    this.applySettings();
    this.syncPauseMenu();

    // Reset completion flags for new play sessions
    this.levelCompleting = false;
    this.isVictory = false;

    this.lastCheckpoint = null;
    this.checkpointsCollected = 0;
    this.keys = {};
    this.wallJumpStaminaTimer = 0;
    this.wallJumpMovementLockTimer = 0;
    this.wallJumpCooldown = 0;

    if (this.isCustomLevel && this.customLevels) {
      this.loadCustomLevel(this.currentCustomLevelIndex || 0);
    } else {
      this.loadCampaignLevel(this.currentLevelIndex || 0);
    }

    this.showPlayerCharacter();
    this.resetPlayerState();

    this.state = "PLAYING";

    // Show HUD
    if (this.checkpointHUD) {
      this.checkpointHUD.style.display = "block";
    }

    const staminaContainer =
      document.getElementById("staminaContainer") ||
      document.getElementById("staminaBar")?.parentElement;
    if (staminaContainer) {
      staminaContainer.style.display = "block";
      staminaContainer.classList.remove("hidden");
    }

    // Hide Main Menu
    if (this.mainMenu) {
      this.mainMenu.classList.remove("hidden");
      this.mainMenu.classList.add("hidden");
    }

    try {
      const canvas = document.querySelector("canvas") || document.body;
      canvas.requestPointerLock?.();
    } catch (err) {
      console.warn("Pointer lock request ignored:", err);
    }
  },

  // =========================
  // PAUSE / RESUME GAME
  // =========================
  ensureBackToEditorButton() {
    const pauseMenu = this.pauseMenu || document.getElementById("pauseMenu");
    if (!pauseMenu || !this.editorSavedBeforePlay) return null;
    let button = document.getElementById("backToEditorButton");
    if (!button) {
      button = document.createElement("button");
      button.id = "backToEditorButton";
      button.type = "button";
      button.textContent = "Back to Editor";
      button.style.cssText = "display:block;width:100%;margin-top:8px;padding:10px;border-radius:7px;border:1px solid rgba(255,255,255,.3);background:#333;color:white;font-weight:bold;cursor:pointer;";
      button.addEventListener("click", () => this.returnToEditorFromPlay());
      pauseMenu.appendChild(button);
    }
    button.style.display = "block";
    return button;
  },

  hideBackToEditorButton() {
    const button = document.getElementById("backToEditorButton");
    if (button) button.style.display = "none";
  },

  pauseGame() {
    this.state = "PAUSED";
    this.keys = {};

    if (this.editorSavedBeforePlay) this.ensureBackToEditorButton();
    else this.hideBackToEditorButton();
    this.syncPauseMenu();

    if (this.pauseMenu) {
      this.pauseMenu.classList.remove("hidden");
      this.pauseMenu.classList.add("visible");
    }

    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch (err) {
      console.warn("Pointer lock exit ignored:", err);
    }
  },

  resumeGame() {
    this.state = "PLAYING";
    this.hideBackToEditorButton();

    this.applyPauseSettings();

    const pauseMenu = this.pauseMenu || document.getElementById("pauseMenu");
    if (pauseMenu) {
      pauseMenu.classList.add("hidden");
      pauseMenu.classList.remove("visible");
    }

    const settingsMenu = this.settingsMenu || document.getElementById("settingsMenu");
    if (settingsMenu) {
      settingsMenu.classList.add("hidden");
      settingsMenu.classList.remove("visible");
    }

    try {
      const canvas = document.querySelector("canvas") || document.body;
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock?.();
      }
    } catch (err) {
      console.warn("Pointer lock request ignored:", err);
    }
  },

  // =========================
  // APPLY SETTINGS
  // =========================
  applySettings() {
    const sensitivitySlider = this.sensitivitySlider || document.getElementById("sensitivitySlider");
    const sensitivityValue = this.sensitivityValue || document.getElementById("sensitivityValue");
    if (sensitivitySlider) {
      const sens = parseFloat(sensitivitySlider.value);
      this.mouseSensitivity = sens;
      if (sensitivityValue) {
        sensitivityValue.textContent = sens.toFixed(3);
      }
    }

    const shadowToggle = this.shadowToggle || document.getElementById("shadowToggle");
    if (shadowToggle && this.renderer) {
      const shadowsEnabled = shadowToggle.checked;
      this.renderer.shadowMap.enabled = shadowsEnabled;
      this.renderer.shadowMap.needsUpdate = true;

      if (this.scene) {
        this.scene.traverse((obj) => {
          if (obj.isMesh && !obj.userData?.isTrigger) {
            obj.castShadow = shadowsEnabled;
            obj.receiveShadow = shadowsEnabled;
          }
        });
      }
    }

    const invertXToggle = this.invertXToggle || document.getElementById("invertX");
    const invertYToggle = this.invertYToggle || document.getElementById("invertY");
    if (invertXToggle) this.invertX = invertXToggle.checked;
    if (invertYToggle) this.invertY = invertYToggle.checked;

    const toggleSprintToggle = this.toggleSprintToggle || document.getElementById("toggleSprint");
    if (toggleSprintToggle) {
      this.toggleSprintEnabled = toggleSprintToggle.checked;
      if (!this.toggleSprintEnabled) {
        this.isSprinting = false;
      }
    }
  },

  applyPauseSettings() {
    if (this.pauseSensitivitySlider) {
      const sens = parseFloat(this.pauseSensitivitySlider.value);
      this.mouseSensitivity = sens;

      if (this.pauseSensitivityValue) {
        this.pauseSensitivityValue.textContent = sens.toFixed(3);
      }
      if (this.sensitivityValue) {
        this.sensitivityValue.textContent = sens.toFixed(3);
      }
    }

    if (this.pauseShadowToggle && this.renderer) {
      const shadowsEnabled = this.pauseShadowToggle.checked;
      this.renderer.shadowMap.enabled = shadowsEnabled;
      this.renderer.shadowMap.needsUpdate = true;

      if (this.scene) {
        this.scene.traverse((obj) => {
          if (obj.isMesh && !obj.userData?.isTrigger) {
            obj.castShadow = shadowsEnabled;
            obj.receiveShadow = shadowsEnabled;
          }
        });
      }
    }

    if (this.pauseInvertXToggle) this.invertX = this.pauseInvertXToggle.checked;
    if (this.pauseInvertYToggle) this.invertY = this.pauseInvertYToggle.checked;

    const pauseToggleSprint = this.pauseToggleSprint || document.getElementById("pauseToggleSprint") || document.getElementById("toggleSprint");
    if (pauseToggleSprint) {
      this.toggleSprintEnabled = pauseToggleSprint.checked;
      if (!this.toggleSprintEnabled) {
        this.isSprinting = false;
      }
    }

    this.syncMainMenu();
  },

  // =========================
  // SYNC MENU UI
  // =========================
  syncPauseMenu() {
    if (this.pauseShadowToggle && this.shadowToggle) {
      this.pauseShadowToggle.checked = this.shadowToggle.checked;
    }

    if (this.sensitivitySlider && this.pauseSensitivitySlider) {
      this.pauseSensitivitySlider.value = this.sensitivitySlider.value;
    }
    if (this.pauseSensitivityValue && this.pauseSensitivitySlider) {
      this.pauseSensitivityValue.textContent = parseFloat(this.pauseSensitivitySlider.value).toFixed(3);
    }

    if (this.pauseInvertXToggle && this.invertXToggle) {
      this.pauseInvertXToggle.checked = this.invertXToggle.checked;
    }
    if (this.pauseInvertYToggle && this.invertYToggle) {
      this.pauseInvertYToggle.checked = this.invertYToggle.checked;
    }

    const toggleSprintToggle = this.toggleSprintToggle || document.getElementById("toggleSprint");
    const pauseToggleSprint = this.pauseToggleSprint || document.getElementById("pauseToggleSprint");
    if (pauseToggleSprint && toggleSprintToggle) {
      pauseToggleSprint.checked = toggleSprintToggle.checked;
    }
  },

  syncMainMenu() {
    if (this.shadowToggle && this.pauseShadowToggle) {
      this.shadowToggle.checked = this.pauseShadowToggle.checked;
    }
    if (this.sensitivitySlider && this.pauseSensitivitySlider) {
      this.sensitivitySlider.value = this.pauseSensitivitySlider.value;
    }
    if (this.sensitivityValue && this.pauseSensitivitySlider) {
      this.sensitivityValue.textContent = parseFloat(this.pauseSensitivitySlider.value).toFixed(3);
    }
    if (this.invertXToggle && this.pauseInvertXToggle) {
      this.invertXToggle.checked = this.pauseInvertXToggle.checked;
    }
    if (this.invertYToggle && this.pauseInvertYToggle) {
      this.invertYToggle.checked = this.pauseInvertYToggle.checked;
    }

    const toggleSprintToggle = this.toggleSprintToggle || document.getElementById("toggleSprint");
    const pauseToggleSprint = this.pauseToggleSprint || document.getElementById("pauseToggleSprint");
    if (toggleSprintToggle && pauseToggleSprint) {
      toggleSprintToggle.checked = pauseToggleSprint.checked;
    }
  },

  // =========================
  // STAMINA UI
  // =========================
  updateStaminaUI() {
    const currentStamina = this.stamina !== undefined ? this.stamina : 100;
    const maxStamina = this.maxStamina || 100;
    const percentage = Math.max(0, Math.min(100, (currentStamina / maxStamina) * 100));

    const staminaFillElements = [
      document.getElementById("staminaFill"),
      document.getElementById("staminaBar"),
      document.getElementById("staminaProgress")
    ];

    staminaFillElements.forEach((el) => {
      if (el) {
        el.style.width = percentage + "%";
      }
    });

    const hud = document.getElementById("hud");
    const staminaContainer =
      document.getElementById("staminaContainer") ||
      document.getElementById("staminaBar")?.parentElement;

    if (this.state === "PLAYING") {
      if (hud) {
        hud.classList.remove("hidden");
        hud.style.display = "block";
      }
      if (staminaContainer) {
        staminaContainer.classList.remove("hidden");
        staminaContainer.style.display = "block";
      }
    }
  },

  loadCustomLevel(levelInput = 0) {
    let levelData = null;

    if (typeof levelInput === "number") {
      this.currentCustomLevelIndex = levelInput;
      levelData = this.customLevels ? this.customLevels[levelInput] : null;
    } else if (typeof levelInput === "object" && levelInput !== null) {
      levelData = levelInput;
    }

    if (!levelData) {
      console.error("Invalid custom level data provided:", levelInput);
      return;
    }

    this.clearCurrentLevel();

    this.isCustomLevel = true;
    this.activeCustomData = levelData;

    const platforms = levelData.platforms || levelData;
    if (Array.isArray(platforms)) {
      this.buildLevelFromData(platforms, levelData);
    }

    this.resetPlayerState();
  },

  nextLevel() {
    if (this.isCustomLevel) {
      this.currentCustomLevelIndex = (this.currentCustomLevelIndex || 0) + 1;
      
      if (this.customLevels && this.currentCustomLevelIndex < this.customLevels.length) {
        this.loadCustomLevel(this.currentCustomLevelIndex);
      } else {
        this.showVictoryMenu();
      }
    } else {
      this.currentLevelIndex = (this.currentLevelIndex || 0) + 1;
      this.currentLevel = this.currentLevelIndex;
      
      if (this.levels && this.currentLevelIndex < this.levels.length) {
        this.loadCampaignLevel(this.currentLevelIndex);
      } else {
        this.showVictoryMenu();
      }
    }
  },

  startCustomCampaign(levels) {
    this.customLevels = levels;
    this.currentCustomLevelIndex = 0;
    this.isCustomLevel = true;
    this.loadCustomLevel(0);
  },

  // ==========================================
  // LEVEL EDITOR IMPORT / EXPORT METHODS
  // ==========================================
  getExportData() {
    if (this.isEditor()) {
      return JSON.stringify(this.getEditorLevelData(), null, 2);
    }

    const platforms = (this.colliders || []).map((obj) => {
      const platform = {
        x: Number((obj.position?.x || 0).toFixed(2)),
        y: Number((obj.position?.y || 0).toFixed(2)),
        z: Number((obj.position?.z || 0).toFixed(2)),
        w: Number((obj.userData?.w || obj.scale?.x || 1).toFixed(2)),
        h: Number((obj.userData?.h || obj.scale?.y || 1).toFixed(2)),
        d: Number((obj.userData?.d || obj.scale?.z || 1).toFixed(2)),
        rotation: {
          x: Number((obj.rotation?.x || 0).toFixed(4)),
          y: Number((obj.rotation?.y || 0).toFixed(4)),
          z: Number((obj.rotation?.z || 0).toFixed(4))
        }
      };

      if (obj.userData && obj.userData.type) {
        platform.type = obj.userData.type;
      }

      return platform;
    });

    const levelData = {
      name: "Custom Level",
      platforms: platforms
    };

    return JSON.stringify(levelData, null, 2);
  },

  loadLevelFromData(jsonString) {
    const statusEl = document.getElementById("editorStatus");
    if (statusEl) statusEl.textContent = "";

    if (!jsonString || !jsonString.trim()) {
      if (statusEl) statusEl.textContent = "Error: Textarea is empty.";
      return false;
    }

    try {
      let data;
      try {
        data = JSON.parse(jsonString);
      } catch (e) {
        data = new Function("return (" + jsonString + ")")();
      }

      let levelsArray = [];

      if (data.levels && Array.isArray(data.levels)) {
        levelsArray = data.levels;
      } else if (Array.isArray(data)) {
        if (data.length > 0 && (data[0].platforms || Array.isArray(data[0]))) {
          levelsArray = data;
        } else {
          levelsArray = [{ platforms: data }];
        }
      } else if (data.platforms && Array.isArray(data.platforms)) {
        levelsArray = [data];
      }

      if (!levelsArray || levelsArray.length === 0) {
        if (statusEl) statusEl.textContent = "Error: No level data found.";
        return false;
      }

      if (levelsArray.length === 1 && levelsArray[0]?.platforms) {
        this.activeCustomData = levelsArray[0];
      }
      this.startCustomCampaign(levelsArray);
      return true;
    } catch (err) {
      if (statusEl) statusEl.textContent = "Invalid format: " + err.message;
      console.error("Invalid level data format:", err);
      return false;
    }
  },

  exportLevelToFile() {
    const textarea = document.getElementById("levelDataTextarea");

    let jsonString =
      textarea && textarea.value.trim() !== ""
        ? textarea.value.trim()
        : this.getExportData();

    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "custom_level.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  // ==========================================
  // LEVEL LOADING & CLEANUP
  // ==========================================
  clearLevel() {
    if (this.platforms && Array.isArray(this.platforms)) {
      this.platforms.forEach(platform => {
        const mesh = platform.mesh || platform;
        if (mesh && mesh.parent) {
          mesh.parent.remove(mesh);
        }
        if (mesh && mesh.geometry) mesh.geometry.dispose();
        if (mesh && mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach(mat => mat.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
    }

    if (this.goalMesh && this.goalMesh.parent) {
      this.goalMesh.parent.remove(this.goalMesh);
      this.goalMesh = null;
    }

    this.platforms = [];
    this.checkpoints = [];
    this.hazards = [];
  },

  clearCurrentLevel() {
    if (!this.colliders) this.colliders = [];
    if (!this.platforms) this.platforms = [];

    const objectsToRemove = [
      ...(this.colliders || []),
      ...(this.platforms || []),
      ...(this.editorObjects || []),
      ...(this.editorPlatforms || []),
      ...(this.checkpointTriggers || []),
      ...(this.goalTriggers || [])
    ];

    const uniqueObjects = Array.from(new Set(objectsToRemove));

    for (const obj of uniqueObjects) {
      if (!obj) continue;
      if (this.scene) {
        this.scene.remove(obj);
      }
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m && m.dispose && m.dispose());
        } else if (obj.material.dispose) {
          obj.material.dispose();
        }
      }
    }

    this.colliders = [];
    this.platforms = [];
    this.editorObjects = [];
    this.editorPlatforms = [];
    this.checkpointTriggers = [];
    this.goalTriggers = [];
  },

  completeLevel() {
    if (this.isCustomLevel) {
      this.nextLevel();
    } else {
      this.currentLevelIndex = (this.currentLevelIndex || 0) + 1;

      if (this.levels && this.currentLevelIndex < this.levels.length) {
        this.loadCampaignLevel(this.currentLevelIndex);
      } else {
        this.showVictoryMenu();
      }
    }
  },

  // =========================
  // VICTORY SCREEN
  // =========================
  showVictoryMenu() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    this.state = "VICTORY";
    this.isVictory = true;

    if (this.checkpointHUD) {
      this.checkpointHUD.style.display = "none";
    }

    const staminaContainer =
      document.getElementById("staminaContainer") ||
      document.getElementById("staminaBar")?.parentElement;
    if (staminaContainer) {
      staminaContainer.style.display = "none";
    }

    const victoryMenu = document.getElementById("victoryMenu");
    if (victoryMenu) {
      victoryMenu.classList.remove("hidden");
      victoryMenu.classList.add("visible");
    } else {
      alert("YOU WIN! You have completed all levels!");
      this.returnToMainMenu();
    }
  },

  // =========================
  // LEVEL LOADING & PROGRESSION
  // =========================
  loadCampaignLevel(levelIndex = 0) {
    this.clearCurrentLevel();
    this.isCustomLevel = false;

    if (!this.levels || levelIndex >= this.levels.length) {
      this.showVictoryMenu();
      return;
    }

    this.currentLevelIndex = levelIndex;
    this.currentLevel = levelIndex;
    this.currentCustomPlatforms = null;
    this.activeLevelStart = null;
    this.activeLevelName = this.levels[levelIndex].name || null;
    this.buildLevelFromData(this.levels[levelIndex].platforms, this.levels[levelIndex]);
  },

  buildLevelFromData(platforms, levelMeta = null) {
    this.clearCurrentLevel();
    if (!Array.isArray(platforms)) return;
    this.levelCompleting = false;
    this.checkpointsCollected = 0;
    this.lastCheckpoint = null;
    this.checkpointTriggers = [];
    this.goalTriggers = [];
    this.activeLevelStart = levelMeta?.start || null;
    this.activeLevelName = levelMeta?.name || null;
    this.levelStartTriggerGrace = 0.45;

    for (const p of platforms) {
      if (!p || typeof p !== "object") continue;
      // Checkpoint/goal are roles on the solid block. Legacy standalone specials
      // are converted to normal solid role blocks for compatibility.
      const normalized = {
        x: Number(p.x) || 0, y: Number(p.y) || 0, z: Number(p.z) || 0,
        w: Math.max(.25, Number(p.w) || 1), h: Math.max(.25, Number(p.h) || 1), d: Math.max(.25, Number(p.d) || 1),
        rotation: p.rotation || {x:0,y:0,z:0},
        type: p.type === "checkpoint" || p.type === "goal" ? p.type : "normal"
      };
      this.createPlatformFromData(normalized);
    }

    const checkpointBlocks = platforms.filter(p => p?.type === "checkpoint");
    const goalBlocks = platforms.filter(p => p?.type === "goal");
    this.totalCheckpoints = checkpointBlocks.length;

    const makeTrigger = (block, type) => {
      const isGoal = type === "goal";
      const bw = Math.max(.25, Number(block.w) || 1);
      const bd = Math.max(.25, Number(block.d) || 1);
      const bh = Math.max(.25, Number(block.h) || 1);
      const h = 3.5;
      const side = block.side === "z" ? "z" : "x";
      const width = side === "z" ? 0.5 : bw;
      const depth = side === "z" ? bd : 0.5;
      const group = new THREE.Group();
      group.position.set(Number(block.x)||0, Number(block.y)||0, Number(block.z)||0);
      group.rotation.set(Number(block.rotation?.x)||0,Number(block.rotation?.y)||0,Number(block.rotation?.z)||0);
      const fill = new THREE.Mesh(new THREE.BoxGeometry(width,h,depth),new THREE.MeshStandardMaterial({color:isGoal?0x777777:0x3399ff,emissive:isGoal?0x222222:0x1144aa,transparent:true,opacity:isGoal?.4:.3,depthWrite:false,side:THREE.DoubleSide}));
      fill.position.y=bh/2+h/2;
      group.add(fill);
      group.userData={isTrigger:true,role:type,blockData:block,collected:false,armed:type!=="checkpoint",side};
      group.castShadow=false;group.receiveShadow=false;
      this.scene.add(group);
      if(isGoal)this.goalTriggers.push(group);else this.checkpointTriggers.push(group);
      return group;
    };
    checkpointBlocks.forEach(p=>makeTrigger(p,"checkpoint"));
    goalBlocks.forEach(p=>makeTrigger(p,"goal"));

    let spawnPos={x:0,y:5,z:0};
    if (this.activeLevelStart) spawnPos={x:Number(this.activeLevelStart.x)||0,y:Number(this.activeLevelStart.y)||2,z:Number(this.activeLevelStart.z)||0};
    else {
      const startPlatform=platforms.find(p=>p?.type==="start"||p?.type==="spawn")||platforms[0];
      if(startPlatform)spawnPos={x:Number(startPlatform.x)||0,y:(Number(startPlatform.y)||0)+(Number(startPlatform.h)||1)/2+2,z:Number(startPlatform.z)||0};
    }
    if(this.player)this.player.position.set(spawnPos.x,spawnPos.y,spawnPos.z);
    this.showPlayerCharacter();
    this.resetPlayerState();
  },

  resetPlayerState() {
    let spawnPos = { x: 0, y: 5, z: 0 };
    if (this.lastCheckpoint) {
      spawnPos = { x: this.lastCheckpoint.x, y: this.lastCheckpoint.y + 2, z: this.lastCheckpoint.z };
    } else if (this.activeLevelStart) {
      spawnPos = {
        x: Number(this.activeLevelStart.x) || 0,
        y: Number(this.activeLevelStart.y) || 2,
        z: Number(this.activeLevelStart.z) || 0
      };
    } else if (this.platforms && this.platforms.length > 0) {
      const startPlatform = this.platforms.find(
        (p) => p.userData && (p.userData.type === "start" || p.userData.type === "spawn")
      );
      if (startPlatform) {
        spawnPos = {
          x: startPlatform.position.x,
          y: startPlatform.position.y + (startPlatform.userData.h || 1) / 2 + 2,
          z: startPlatform.position.z
        };
      }
    }

    if (this.player) {
      if (this.player.position && typeof this.player.position.set === "function") {
        this.player.position.set(spawnPos.x, spawnPos.y, spawnPos.z);
      }
      this.player.visible = true;
    }

    if (this.playerMesh) {
      this.playerMesh.visible = true;
    }

    if (this.camera && this.player && this.camera.position && this.camera.parent !== this.player) {
      this.camera.position.set(spawnPos.x, spawnPos.y + 1.6, spawnPos.z);
    }

    if (this.velocity && typeof this.velocity.set === "function") {
      this.velocity.set(0, 0, 0);
    }
    if (this.moveVelocity && typeof this.moveVelocity.set === "function") {
      this.moveVelocity.set(0, 0, 0);
    }

    this.isWallRunning = false;
    this.isWallSliding = false;
    this.isWallClinging = false;
    this.isTouchingWall = false;
    this.wallRunTimer = 0;
    this.wallJumpLockTimer = 0;
    this.wallJumpCooldown = 0;
    this.wallJumpStaminaTimer = 0;
    this.wallJumpMovementLockTimer = 0;

    this.maxStamina = this.maxStamina || 100;
    this.stamina = this.maxStamina;
    this.updateStaminaUI();
  },

  showPlayerCharacter() {
    if (this.player) {
      if (this.scene && !this.scene.children.includes(this.player)) {
        this.scene.add(this.player);
      }
      this.player.visible = true;
    }
    if (this.playerMesh) {
      if (this.scene && !this.scene.children.includes(this.playerMesh)) {
        this.scene.add(this.playerMesh);
      }
      this.playerMesh.visible = true;
    }
  },

  hidePlayerCharacter() {
    if (this.player) {
      this.player.visible = false;
      if (this.scene) this.scene.remove(this.player);
    }
    if (this.playerMesh) {
      this.playerMesh.visible = false;
      if (this.scene) this.scene.remove(this.playerMesh);
    }
  },

  restartLevel() {
    this.lastCheckpoint = null;
    this.checkpointsCollected = 0;

    if (this.isCustomLevel) {
      const savedData = this.activeCustomData;

      this.clearCurrentLevel();
      this.isCustomLevel = true;
      this.activeCustomData = savedData;

      if (savedData && (savedData.platforms || Array.isArray(savedData))) {
        const platforms = savedData.platforms || savedData;
        this.buildLevelFromData(platforms);
        this.resetPlayerState();
      } else if (this.customLevels && this.customLevels[this.currentCustomLevelIndex || 0]) {
        this.loadCustomLevel(this.currentCustomLevelIndex || 0);
      } else {
        this.resetPlayerState();
      }
    } else if (this.levels && this.levels[this.currentLevelIndex || 0]) {
      this.loadCampaignLevel(this.currentLevelIndex || 0);
    } else {
      this.resetPlayerState();
    }

    this.resumeGame();
  },

  togglePause() {
    const settingsMenu = document.getElementById("settingsMenu");
    const isSettingsOpen =
      settingsMenu &&
      !settingsMenu.classList.contains("hidden") &&
      settingsMenu.style.display !== "none";

    if (isSettingsOpen) {
      settingsMenu.classList.add("hidden");
      settingsMenu.classList.remove("visible");

      this.state = "PAUSED";
      const pauseMenu = document.getElementById("pauseMenu");
      if (pauseMenu) {
        pauseMenu.classList.remove("hidden");
        pauseMenu.classList.add("visible");
      }
      return;
    }

    if (this.state === "PLAYING") {
      this.pauseGame();
    } else if (this.state === "PAUSED") {
      this.resumeGame();
    }
  },

  openSettings() {
    this.previousState = this.state;

    const menus = document.querySelectorAll(".menu");
    menus.forEach((m) => {
      m.classList.add("hidden");
      m.classList.remove("visible");
    });

    const settingsMenu = document.getElementById("settingsMenu");
    if (settingsMenu) {
      settingsMenu.classList.remove("hidden");
      settingsMenu.classList.add("visible");
    }
  },

  closeSettings() {
    this.applySettings();
    this.syncPauseMenu();

    const settingsMenu = document.getElementById("settingsMenu");
    if (settingsMenu) {
      settingsMenu.classList.add("hidden");
      settingsMenu.classList.remove("visible");
    }

    if (this.previousState === "PAUSED" || this.state === "PAUSED") {
      this.state = "PAUSED";
      const pauseMenu = document.getElementById("pauseMenu");
      if (pauseMenu) {
        pauseMenu.classList.remove("hidden");
        pauseMenu.classList.add("visible");
      }
    } else {
      this.returnToMainMenu();
    }
  },

  // =========================
  // MENU BACKGROUND CONTROLLER
  // =========================
  setupMenuView() {
    this.state = "MENU";

    // Load Level 1 background graphics
    this.clearCurrentLevel();
    this.loadCampaignLevel(0);
    this.hidePlayerCharacter();

    // Hide active HUD components
    const checkpointHUD = this.checkpointHUD || document.getElementById("checkpointHUD");
    if (checkpointHUD) {
      checkpointHUD.style.display = "none";
    }

    const staminaContainer =
      document.getElementById("staminaContainer") ||
      document.getElementById("staminaBar")?.parentElement;
    if (staminaContainer) {
      staminaContainer.style.display = "none";
    }

    // Release mouse lock
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch (err) {
      console.warn("Pointer lock exit ignored:", err);
    }

    // Reset menu orbit angle
    this.menuAngle = 0;
    this.updateMenuCamera(0);
  },

  updateMenuCamera(delta = 0) {
    // Slowly orbit the camera around Level 1 for a dynamic background
    this.menuAngle = (this.menuAngle || 0) + delta * 0.15;

    const radius = 45;
    const height = 25;
    const centerX = 0;
    const centerZ = -30;

    this.camera.position.x = centerX + Math.cos(this.menuAngle) * radius;
    this.camera.position.y = height + Math.sin(this.menuAngle * 0.5) * 4;
    this.camera.position.z = centerZ + Math.sin(this.menuAngle) * radius;

    this.camera.lookAt(centerX, 8, centerZ);
  },

  // =========================
  // RETURN TO MAIN MENU
  // =========================
  returnToMainMenu() {
    this.editorSavedBeforePlay = null;
    this.hideBackToEditorButton();
    this.state = "MENU";
    this.levelCompleting = false;
    this.isVictory = false;

    // Reset menu visibilities
    const menus = document.querySelectorAll(".menu");
    menus.forEach((m) => {
      m.classList.add("hidden");
      m.classList.remove("visible");
      m.style.display = "";
    });

    const mainMenu = document.getElementById("mainMenu");
    if (mainMenu) {
      mainMenu.classList.remove("hidden");
      mainMenu.classList.add("visible");
    }

    // Re-initialize Level 1 as the background
    this.setupMenuView();
  },

  colliders: [],
  platforms: [],

  levels: [
    {
      name: "Level 1",
      platforms: [
        { x: 0, y: -0.5, z: 0, w: 40, h: 1, d: 40 },
        { x: 0, y: 0, z: -10, w: 6, h: 4, d: 6},
        { x: 8, y: 4, z: -18, w: 6, h: 1, d: 6 },
        { x: -8, y: 6, z: -26, w: 6, h: 1, d: 6},
        { x: 0, y: 9, z: -36, w: 10, h: 1, d: 10, type: "checkpoint"},

        // MAIN WALL JUMP SECTION
        { x: 0, y: 38, z: -108, w: 4, h: 1, d: 4 },
        { x: -6, y: 42, z: -116, w: 2, h: 14, d: 4 },
        { x: 6, y: 46, z: -124, w: 2, h: 14, d: 4},
        { x: 0, y: 54, z: -132, w: 12, h: 1, d: 12, type: "goal"  },

        // EARLY WALL SECTION
        { x: -6, y: 12, z: -44, w: 2, h: 8, d: 4 },
        { x: 6, y: 14, z: -52, w: 2, h: 8, d: 4 },
        { x: -6, y: 17, z: -60, w: 2, h: 8, d: 4 },
        { x: 6, y: 20, z: -68, w: 2, h: 8, d: 4 },

        // Tower platform
        { x: 0, y: 24, z: -80, w: 8, h: 1, d: 16},

        // Tower section
        { x: 0, y: 37, z: -84, w: 8, h: 25, d: 8},

        // Final goal
        { x: 0, y: 50, z: -85, w: 14, h: 1, d: 10, type: "checkpoint" }
      ]
    },
    {
      name: "Level 2",
      platforms: [
        { x: 0, y: -0.5, z: 0, w: 50, h: 1, d: 50 },
        { x: 0, y: -0.5, z: -50, w: 4, h: 1, d: 6 },
        { x: 18, y: 1.5, z: -65, w: 4, h: 1, d: 6 },
        { x: 9, y: 1.5, z: -84, w: 4, h: 1, d: 2 },
        { x: 9, y: 4.5, z: -86, w: 4, h: 2, d: 2 },
        { x: 9, y: 9, z: -80, w: 4, h: 1.4, d: 2 },
        { x: -9, y: 13, z: -85, w: 4, h: 1.4, d: 2 },
        { x: -9, y: 20, z: -94, w: 4, h: 10, d: 2, type: "goal" },
        { x: -9, y: 12, z: -108, w: 8, h: 1, d: 8, type: "checkpoint" }
      ]
    },
    {
      name: "Level 3",
      platforms: [
        { x: 0, y: -0.5, z: 0, w: 40, h: 1, d: 40 },
        { x: 0, y: -0.5, z: -40, w: 40, h: 1, d: 40 , type: "goal"}
      ]
    },
    {
      name: "Level 4",
      platforms: [
        { x: 0, y: -0.5, z: 0, w: 40, h: 1, d: 40 },
        { x: 0, y: -0.5, z: -40, w: 40, h: 1, d: 40 , type: "goal"}
      ]
    },
    {
      name: "Level 5",
      platforms: [
        { x: 0, y: -0.5, z: 0, w: 40, h: 1, d: 40 },
        { x: 0, y: -0.5, z: -40, w: 40, h: 1, d: 40 , type: "checkpoint"},
        { x: 0, y: -0.5, z: -80, w: 40, h: 1, d: 40 , type: "goal"}
      ]
    }
  ],

  currentLevel: 0,
  
  // Input
  keys: {},

  // Camera
  cameraRotation: Math.PI,
  cameraPitch: 0,

  // Settings
  gravity: 28,
  moveSpeed: 7,
  jumpForce: 11,
  sprintMultiplier: 1.7,
  mouseSensitivity: 0.002,

  // State
  canJump: false,

  // ==============================
  // INIT
  // ==============================
  init() {
    this.toggleSprintToggle = document.getElementById("toggleSprint");
    this.state = "MENU"; 
    this.playerState = "normal";

    this.maxStamina = 100;
    this.stamina = this.maxStamina;

    this.staminaCostMantle = 22;
    this.staminaCostJump = 15;

    // Menus
    this.mainMenu = document.getElementById("mainMenu");
    this.pauseMenu = document.getElementById("pauseMenu");
    this.settingsMenu = document.getElementById("settingsMenu");
    this.levelEditorMenu = document.getElementById("levelEditorMenu");

    // Buttons
    this.playButton = document.getElementById("playButton");
    this.resumeButton = document.getElementById("resumeButton");
    this.openSettingsButton = document.getElementById("openSettingsButton");
    this.openSettingsFromPause = document.getElementById("openSettingsFromPause");
    this.backFromSettingsButton = document.getElementById("backFromSettingsButton");
    this.openLevelEditorButton = document.getElementById("openLevelEditorButton");
    this.backFromEditorButton = document.getElementById("backFromEditorButton");

    // Settings UI
    this.shadowToggle = document.getElementById("shadowToggle");
    this.sensitivitySlider = document.getElementById("sensitivitySlider");
    this.sensitivityValue = document.getElementById("sensitivityValue");
    this.invertYToggle = document.getElementById("invertYToggle");
    this.invertXToggle = document.getElementById("invertXToggle");
    this.toggleSprintToggle = document.getElementById("toggleSprint");

    // Pause UI
    this.pauseShadowToggle = document.getElementById("pauseShadowToggle");
    this.pauseSensitivitySlider = document.getElementById("pauseSensitivitySlider");
    this.pauseSensitivityValue = document.getElementById("pauseSensitivityValue");
    this.pauseInvertYToggle = document.getElementById("pauseInvertYToggle");
    this.pauseInvertXToggle = document.getElementById("pauseInvertXToggle");
    this.pauseToggleSprint = document.getElementById("pauseToggleSprint");

    this.setupMenu();

    this.createCheckpointHUD();

    this.clock = new THREE.Clock();

    this.createScene();
    this.createRenderer();
    this.createCamera();
    this.createLights();
    this.createWorld();
    this.createPlayer();
    this.setupControls();

    // Build the Level 1 background display
    this.setupMenuView();

    this.animate();
  },

  // ==============================
  // SCENE
  // ==============================
  createScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.Fog(0x87ceeb, 25, 100);
  },

  createCheckpointHUD() {
    if (this.checkpointHUD) {
      this.checkpointHUD.remove();
    }

    const hud = document.createElement("div");

    hud.style.position = "fixed";
    hud.style.top = "16px";
    hud.style.left = "16px";
    hud.style.padding = "10px 14px";
    hud.style.background = "rgba(0,0,0,.55)";
    hud.style.border = "2px solid white";
    hud.style.borderRadius = "10px";
    hud.style.color = "white";
    hud.style.fontFamily = "Arial, sans-serif";
    hud.style.fontSize = "18px";
    hud.style.fontWeight = "bold";
    hud.style.textShadow = "0 1px 3px rgba(0,0,0,.8)";
    hud.style.pointerEvents = "none";
    hud.style.zIndex = "100";

    hud.innerHTML = "0/0";

    document.body.appendChild(hud);
    this.checkpointHUD = hud;
  },

  updateCheckpointHUD() {
    if (!this.checkpointHUD) return;

    const current = this.checkpointsCollected ?? 0;
    const total = this.totalCheckpoints ?? 0;

    this.checkpointHUD.innerHTML = `${current}/${total}`;

    const unlocked = current >= total;
    this.checkpointHUD.style.borderColor = unlocked ? "#ff4444" : "#ffffff";
  },

  createRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true
    });

    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;

    document.body.appendChild(this.renderer.domElement);
  },

  createCamera() {
    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );

    this.camera.position.set(0, 3, 6);
  },

  createLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.45);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(25, 60, 20);
    sun.castShadow = true;

    sun.shadow.mapSize.width = 4096;
    sun.shadow.mapSize.height = 4096;

    const size = 80;
    sun.shadow.camera.left = -size;
    sun.shadow.camera.right = size;
    sun.shadow.camera.top = 120;
    sun.shadow.camera.bottom = -40;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 250;

    sun.shadow.bias = -0.0001;
    sun.shadow.normalBias = 0.01;
    sun.shadow.radius = 1;

    this.scene.add(sun);
    this.scene.add(sun.target);

    this.sun = sun;
    this.sunTarget = new THREE.Vector3();
  },

  // ==============================
  // TEXTURES
  // ==============================
  createCheckerTexture(color1, color2) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext("2d");
    const squares = 8, squareSize = size / squares;
    for (let y = 0; y < squares; y++) for (let x = 0; x < squares; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? color1 : color2;
      ctx.fillRect(x * squareSize, y * squareSize, squareSize, squareSize);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  },

  applyConsistentBoxUVs(geometry, w, h, d, tileSize = 2) {
    // BoxGeometry gives every face a 0..1 UV range, which stretches the
    // checkerboard on tall blocks. Scale each face's UVs by its physical
    // dimensions so one checker cell stays roughly the same world size.
    const uv = geometry.attributes.uv;
    const faceSizes = [
      [d, h], [d, h], [w, d], [w, d], [w, h], [w, h]
    ];
    for (let face = 0; face < 6; face++) {
      const [uSize, vSize] = faceSizes[face];
      const uRepeat = Math.max(1, uSize / tileSize);
      const vRepeat = Math.max(1, vSize / tileSize);
      const start = face * 4;
      for (let i = 0; i < 4; i++) {
        const idx = start + i;
        uv.setXY(idx, uv.getX(idx) * uRepeat, uv.getY(idx) * vRepeat);
      }
    }
    uv.needsUpdate = true;
    return geometry;
  },

  // ==============================
  // WORLD
  // ==============================
  createWorld() {
    this.checkpointsCollected = 0;
    this.totalCheckpoints = 0;
    this.checkpointAnimating = false;
    this.checkpointCollected = false;
    this.checkpointTriggers = [];
    this.goalTriggers = [];
    this.lastCheckpoint = null;
    this.platforms = [];
    this.colliders = [];
    this.loadCampaignLevel(this.currentLevel || 0);
  },

  createPlatformFromData(data) {
    const texture = this.createCheckerTexture("#c8c8c8", "#a8a8a8");
    const geometry = this.applyConsistentBoxUVs(new THREE.BoxGeometry(data.w, data.h, data.d), data.w, data.h, data.d);
    const material = new THREE.MeshStandardMaterial({ map: texture });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(data.x, data.y, data.z);
    mesh.rotation.set(Number(data.rotation?.x)||0,Number(data.rotation?.y)||0,Number(data.rotation?.z)||0);
    mesh.userData = {w:data.w,h:data.h,d:data.d,type:data.type||"normal",editorData:{...data},isSolid:true};
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.platforms.push(mesh);
    return mesh;
  },

  createStandaloneTriggerFromData(data, type) {
    // Legacy API compatibility: roles are now attached to solid blocks.
    return null;
  },

  // ==============================
  // PLAYER
  // ==============================
  createPlayer() {
    const geometry = new THREE.CapsuleGeometry(0.5, 1);
    const material = new THREE.MeshStandardMaterial({ color: 0xff4444 });

    this.player = new THREE.Mesh(geometry, material);
    this.player.position.set(0, 3, 0);
    this.player.castShadow = true;

    this.scene.add(this.player);
  },
  
  // ==========================================
  // FULL 3D LEVEL EDITOR
  // ==========================================
  enterLevelEditor(options = {}) {
    const fromNewLevel = options.newLevel === true;

    this.state = "EDITOR";
    this.isCustomLevel = true;
    this.hidePlayerCharacter();
    this.lastCheckpoint = null;
    this.checkpointsCollected = 0;
    this.velocity.set(0, 0, 0);
    this.moveVelocity.set(0, 0, 0);
    this.keys = {};

    if (fromNewLevel) {
      this.clearCurrentLevel();
      this.activeCustomData = null;
      this.activeLevelStart = null;
      this.activeLevelName = "New Level";
      this.editorLevelName = "New Level";
      this.editorStart = { x: 0, y: 2, z: 0 };
      this.editorObjects = [];
    }

    this.editorMode = "select";
    this.editorLockedAxis = null;
    this.editorPlacementRole = "normal";
    this.editorSelectedObjects = [];
    this.editorSelected = null;
    this.editorStartSelected = false;
    this.editorSelectionAnchor = null;
    this.editorHeldTransformKeys = {};
    this.editorTransformChanged = false;
    this.editorInitialized = true;

    // UI creation is intentionally DOM-only. It never clears level objects.
    this.closeEditorUI();
    this.createEditorUI();
    this.createEditorGrid();
    this.createEditorStartMarker();
    this.syncEditorFromCurrentLevel();
    // Start the free camera at the old editor's comfortable starting view.
    if(this.camera){
      const horizontal=Math.cos(this.editorCameraPitch)*this.editorCameraDistance;
      const vertical=Math.sin(this.editorCameraPitch)*this.editorCameraDistance;
      this.camera.position.set(
        Math.sin(this.editorCameraYaw)*horizontal,
        vertical,
        Math.cos(this.editorCameraYaw)*horizontal
      );
    }
    this.updateEditorCamera(true);
    this.updateEditorSelectionUI();
    this.updateEditorStatus();
    this.editorResetHistory();
    this.editorRecordHistory("Open editor");

    const oldEditorMenu = document.getElementById("levelEditorMenu");
    if (oldEditorMenu) {
      oldEditorMenu.classList.add("hidden");
      oldEditorMenu.classList.remove("visible");
    }
    const mainMenu = document.getElementById("mainMenu");
    if (mainMenu) {
      mainMenu.classList.add("hidden");
      mainMenu.classList.remove("visible");
    }
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch (err) {
      console.warn("Editor pointer lock release ignored:", err);
    }
  },

  closeEditorUI() {
    // IMPORTANT: this only removes editor UI/overlays. Level objects are preserved.
    if (this.editorUI?.parentNode) this.editorUI.parentNode.removeChild(this.editorUI);
    this.editorUI = null;
    this.editorStatusElement = null;
    this.editorFields = null;
    this.editorSelectedInfo = null;
    this.removeEditorSelection();
    this.removeEditorPreview();
    this.removeEditorStartMarker();
    this.disposeEditorPalettePreview();
    if (this.editorGrid?.parent) this.editorGrid.parent.remove(this.editorGrid);
    this.editorGrid = null;
    if (this.editorKeybindModal?.parentNode) this.editorKeybindModal.parentNode.removeChild(this.editorKeybindModal);
    this.editorKeybindModal = null;
    this.editorOrbiting = false;
    this.editorPanning = false;
    this.editorDrag = null;
    this.removeEditorAxisConstraintRay();
    this.removeEditorAxisLockGuide();
  },

  exitLevelEditor() {
    this.closeEditorUI();
    this.editorInitialized = false;
    this.editorSelectedObjects = [];
    this.editorSelected = null;
    this.editorStartSelected = false;
    this.state = "MENU";
    this.isCustomLevel = false;
    this.activeLevelStart = null;
    const mainMenu = document.getElementById("mainMenu");
    const levelEditorMenu = document.getElementById("levelEditorMenu");
    if (levelEditorMenu) {
      levelEditorMenu.classList.add("hidden");
      levelEditorMenu.classList.remove("visible");
    }
    if (mainMenu) {
      mainMenu.classList.remove("hidden");
      mainMenu.classList.add("visible");
    }
    this.setupMenuView();
  },

  createEditorUI() {
    const ui = document.createElement("div");
    ui.id = "threeLevelEditorUI";
    Object.assign(ui.style, {
      position: "fixed", inset: "0", zIndex: "1000", pointerEvents: "none",
      fontFamily: "Arial, sans-serif", color: "white"
    });

    const makeButton = (label, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label;
      Object.assign(b.style, {
        padding: "7px 9px", border: "1px solid rgba(255,255,255,.28)",
        borderRadius: "7px", background: "#222", color: "white", cursor: "pointer",
        fontWeight: "bold", boxSizing: "border-box"
      });
      b.addEventListener("click", fn);
      return b;
    };

    const panel = document.createElement("div");
    Object.assign(panel.style, {
      position: "relative", width: "350px",
      maxHeight: "calc(100vh - 24px)", overflowY: "auto", padding: "12px",
      background: "rgba(10,10,10,.9)", border: "1px solid rgba(255,255,255,.35)",
      borderRadius: "10px", boxSizing: "border-box", pointerEvents: "auto",
      backdropFilter: "blur(8px)"
    });

    const title = document.createElement("div");
    title.textContent = "FULL 3D LEVEL EDITOR";
    Object.assign(title.style, {fontWeight:"bold",fontSize:"19px",marginBottom:"9px"});
    panel.appendChild(title);

    const topRow = document.createElement("div");
    topRow.style.display = "grid";
    topRow.style.gridTemplateColumns = "repeat(4, 1fr)";
    topRow.style.gap = "5px";
    const modeButton = (label, key, hotkey) => {
      const b = makeButton(`${hotkey} ${label}`, () => {
        this.editorMode = key;
        this.removeEditorPreview();
        this.setEditorPalettePreviewVisible(key === "place");
        if(this.editorPlacePanel)this.editorPlacePanel.style.display=key==="place"?"block":"none";if(this.editorRightInfo)this.editorRightInfo.style.display=key==="place"?"none":"block";
        if (key === "place") this.ensureEditorPreview();
        this.updateEditorSelectionHelper();
        this.editorUpdateModeButtons();
        this.updateEditorStatus();
      });
      this.editorModeButtons ||= {};
      this.editorModeButtons[key] = b;
      return b;
    };
    topRow.append(
      modeButton("Select", "select", "1"),
      modeButton("Place", "place", "2"),
      modeButton("Scale", "scale", "3"),
      modeButton("Rotate", "rotate", "4")
    );
    panel.appendChild(topRow);

    const historyRow = document.createElement("div");
    historyRow.style.display = "grid";
    historyRow.style.gridTemplateColumns = "1fr 1fr 1fr";
    historyRow.style.gap = "5px";
    historyRow.style.marginTop = "6px";
    historyRow.append(
      makeButton("Undo", () => this.editorUndo()),
      makeButton("Redo", () => this.editorRedo()),
      makeButton("Keybinds", () => this.toggleEditorKeybinds())
    );
    panel.appendChild(historyRow);

    const actionRow = document.createElement("div");
    actionRow.style.display = "grid";
    actionRow.style.gridTemplateColumns = "repeat(3, 1fr)";
    actionRow.style.gap = "5px";
    actionRow.style.marginTop = "6px";
    actionRow.append(
      makeButton("New Level", () => this.enterLevelEditor({newLevel:true})),
      makeButton("Play Level", () => this.playEditorLevel()),
      makeButton("Export", () => this.exportEditorLevel()),
      makeButton("Import", () => this.editorImportFileInput?.click()),
      makeButton("Exit", () => this.exitLevelEditor())
    );
    panel.appendChild(actionRow);

    const paletteTitle = document.createElement("div");
    paletteTitle.textContent = "Block Palette";
    paletteTitle.style.cssText = "font-weight:bold;margin:12px 0 6px;border-bottom:1px solid rgba(255,255,255,.2);padding-bottom:4px";

    const paletteCard = document.createElement("div");
    Object.assign(paletteCard.style, {background:"rgba(255,255,255,.06)",padding:"7px",borderRadius:"8px"});
    const paletteCanvas = document.createElement("canvas");
    paletteCanvas.width = 230; paletteCanvas.height = 130;
    paletteCanvas.style.width = "100%";
    paletteCanvas.style.height = "130px";
    paletteCanvas.style.display = "block";
    paletteCanvas.style.background = "#111";
    const roleRow = document.createElement("div");
    roleRow.style.display = "grid"; roleRow.style.gridTemplateColumns = "repeat(3,1fr)"; roleRow.style.gap = "5px"; roleRow.style.marginTop = "24px";
    this.editorRoleButtons = {};
    for (const role of ["normal","checkpoint","goal"]) {
      const b = makeButton(role[0].toUpperCase()+role.slice(1), () => {
        this.editorPlacementRole = role;
        this.updateEditorRoleButtons();
        this.updateEditorPalettePreview();
        if (this.editorMode === "place") this.ensureEditorPreview(true);
      });
      this.editorRoleButtons[role] = b;
      roleRow.appendChild(b);
    }
    paletteCard.appendChild(roleRow);
    const placeNow = makeButton("Place Block (2)", () => {
      this.editorMode = "place"; if(this.editorPlacePanel)this.editorPlacePanel.style.display="block"; this.ensureEditorPreview(true); this.editorUpdateModeButtons(); this.updateEditorStatus();
    });
    placeNow.style.marginTop = "8px";
    paletteCard.appendChild(placeNow);
    const gateSideRow=document.createElement("div");gateSideRow.style.display="grid";gateSideRow.style.gridTemplateColumns="1fr 1fr";gateSideRow.style.gap="5px";gateSideRow.style.marginTop="8px";
    this.editorPlacementSide=this.editorPlacementSide||"x";
    for(const side of ["x","z"]){const b=makeButton(`Gate spans ${side.toUpperCase()}`,()=>{this.editorPlacementSide=side;this.updateEditorRoleButtons();this.updateEditorPalettePreview();if(this.editorMode==="place")this.ensureEditorPreview(true);});b.dataset.gateSide=side;gateSideRow.appendChild(b);}
    this.editorGateSideButtons={x:gateSideRow.children[0],z:gateSideRow.children[1]};
    paletteCard.appendChild(gateSideRow);

    // Keep the rotating 3D block preview at the TOP of the Place Mode panel.
    // The picker controls stay underneath it.
    paletteCanvas.style.marginTop = "0";
    paletteCanvas.style.marginBottom = "12px";
    paletteCanvas.style.borderRadius = "7px";

    this.editorPaletteCard=paletteCard;
    this.editorPaletteCanvas = paletteCanvas;
    this.createEditorPalettePreview();
    this.setEditorPalettePreviewVisible(this.editorMode === "place");

    const triggerRow = document.createElement("div");
    triggerRow.style.cssText="display:flex;flex-direction:column;gap:6px;margin-top:7px;font-size:12px";
    const triggerToggle = document.createElement("label");
    triggerToggle.style.cssText="display:flex;align-items:center;gap:7px";
    const triggerCheck = document.createElement("input"); triggerCheck.type="checkbox"; triggerCheck.checked=this.editorShowTriggers;
    triggerCheck.addEventListener("change",()=>{this.editorShowTriggers=triggerCheck.checked;this.updateAllEditorRoleVisuals();});
    triggerToggle.append(triggerCheck,document.createTextNode("Show trigger labels"));
    const markerToggle=document.createElement("label"); markerToggle.style.cssText="display:flex;align-items:center;gap:7px";
    const markerCheck=document.createElement("input"); markerCheck.type="checkbox"; markerCheck.checked=this.editorShowMarkersThroughWalls;
    markerCheck.addEventListener("change",()=>{this.editorShowMarkersThroughWalls=markerCheck.checked;this.updateAllEditorRoleVisuals();this.updateEditorStartMarker();});
    markerToggle.append(markerCheck,document.createTextNode("Show Start / Checkpoints / Goals"));
    const alignToggle=document.createElement("label"); alignToggle.style.cssText="display:flex;align-items:center;gap:7px";
    const alignCheck=document.createElement("input"); alignCheck.type="checkbox"; alignCheck.checked=this.editorAutoAlign;
    alignCheck.addEventListener("change",()=>this.editorAutoAlign=alignCheck.checked);
    alignToggle.append(alignCheck,document.createTextNode("Auto-align blocks"));
    triggerRow.append(triggerToggle,markerToggle,alignToggle); panel.appendChild(triggerRow);

    const levelNameTitle=document.createElement("div");levelNameTitle.textContent="Level";levelNameTitle.style.cssText="font-weight:bold;margin:12px 0 6px;border-bottom:1px solid rgba(255,255,255,.2);padding-bottom:4px";panel.appendChild(levelNameTitle);
    const levelNameInput=document.createElement("input");levelNameInput.type="text";levelNameInput.value=this.editorLevelName||"Untitled Level";levelNameInput.placeholder="Level name";Object.assign(levelNameInput.style,{width:"100%",boxSizing:"border-box",padding:"6px",borderRadius:"5px",border:"1px solid rgba(255,255,255,.2)",background:"#151515",color:"white"});levelNameInput.addEventListener("change",()=>{this.editorLevelName=levelNameInput.value.trim()||"Untitled Level";this.editorRecordHistory("Rename level");});panel.appendChild(levelNameInput);this.editorLevelNameField=levelNameInput;

    const inspectorTitle = document.createElement("div");
    inspectorTitle.textContent = "Inspector";
    inspectorTitle.style.cssText = "font-weight:bold;margin:12px 0 6px;border-bottom:1px solid rgba(255,255,255,.2);padding-bottom:4px";
    panel.appendChild(inspectorTitle);

    const makeField = (label, value, step, onInput) => {
      const wrap = document.createElement("label");
      wrap.style.display = "grid"; wrap.style.gridTemplateColumns = "80px 1fr"; wrap.style.gap = "6px"; wrap.style.alignItems = "center"; wrap.style.marginBottom = "4px";
      const span = document.createElement("span"); span.textContent = label; span.style.fontSize = "12px";
      const input = document.createElement("input"); input.type = "number"; input.step = String(step); input.value = String(value);
      Object.assign(input.style,{width:"100%",boxSizing:"border-box",padding:"5px",borderRadius:"5px",border:"1px solid rgba(255,255,255,.2)",background:"#151515",color:"white"});
      input.addEventListener("change", () => onInput(Number(input.value)));
      wrap.append(span,input); return {wrap,input};
    };
    const fields = {};
    for (const [key,label,step] of [["x","X",0.1],["y","Y",0.1],["z","Z",0.1],["w","Width",0.1],["h","Height",0.1],["d","Depth",0.1],["rx","Rot X°",1],["ry","Rot Y°",1],["rz","Rot Z°",1]]) {
      const f=makeField(label,0,step,v=>this.editorFieldChanged(key,v)); fields[key]=f.input; panel.appendChild(f.wrap);
    }
    this.editorFields = fields;

    const roleTitle=document.createElement("div");roleTitle.textContent="Block Role";roleTitle.style.cssText="font-weight:bold;margin:9px 0 5px;font-size:12px";panel.appendChild(roleTitle);
    const roleInspectorRow=document.createElement("div");roleInspectorRow.style.cssText="display:grid;grid-template-columns:repeat(3,1fr);gap:5px";
    this.editorInspectorRoleButtons={};
    for(const role of ["normal","checkpoint","goal"]){const b=makeButton(role[0].toUpperCase()+role.slice(1),()=>this.setSelectedEditorRole(role));this.editorInspectorRoleButtons[role]=b;roleInspectorRow.appendChild(b);}panel.appendChild(roleInspectorRow);

    const dirTitle=document.createElement("div");dirTitle.textContent="Directional Scale (adds to one side; opposite side stays fixed)";dirTitle.style.cssText="font-weight:bold;margin:10px 0 5px;font-size:12px";panel.appendChild(dirTitle);
    const dirGrid=document.createElement("div");dirGrid.style.cssText="display:grid;grid-template-columns:1fr 1fr;gap:4px";
    this.editorDirectionalFields={};
    for(const [key,label] of [["x+","+X"],["x-","-X"],["y+","+Y"],["y-","-Y"],["z+","+Z"],["z-","-Z"]]){const f=makeField(label,0,.1,v=>this.editorDirectionalScaleChanged(key,v));this.editorDirectionalFields[key]=f.input;dirGrid.appendChild(f.wrap);}panel.appendChild(dirGrid);

    const startInfo = document.createElement("div");
    startInfo.style.cssText = "font-size:12px;margin-top:7px;padding:6px;background:rgba(0,255,80,.08);border-radius:6px";
    this.editorStartInfo = startInfo; panel.appendChild(startInfo);

    const gridTitle = document.createElement("div");
    gridTitle.textContent = "Grid / Snap"; gridTitle.style.cssText = "font-weight:bold;margin:12px 0 6px;border-bottom:1px solid rgba(255,255,255,.2);padding-bottom:4px"; panel.appendChild(gridTitle);
    const gridRow = document.createElement("div"); gridRow.style.display="grid"; gridRow.style.gridTemplateColumns="1fr 1fr"; gridRow.style.gap="5px";
    const gf=makeField("Grid Size",this.editorGridSize,1,v=>{this.editorGridSize=Math.max(2,Math.round(v));this.createEditorGrid();});
    const sf=makeField("Step",this.editorGridStep,.25,v=>{this.editorGridStep=Math.max(.25,Number(v)||1);this.createEditorGrid();});
    this.editorGridSizeField=gf.input; this.editorGridStepField=sf.input; gridRow.append(gf.wrap,sf.wrap); panel.appendChild(gridRow);
    const snapWrap=document.createElement("label"); snapWrap.style.cssText="display:flex;align-items:center;gap:7px;font-size:12px;margin-top:5px";
    const snap=document.createElement("input"); snap.type="checkbox"; snap.checked=this.editorSnapEnabled; snap.addEventListener("change",()=>this.editorSnapEnabled=snap.checked);
    snapWrap.append(snap,document.createTextNode("Snap to grid (hold Shift to disable while dragging)")); panel.appendChild(snapWrap);

    // Axis selection is now done directly with the X/Y/Z keys while transforming.
    // The old side-panel X/Y/Z buttons were redundant and have been removed.
    this.editorAxisButtons={};

    const status=document.createElement("div"); status.style.cssText="font-size:12px;min-height:42px;margin-top:9px;white-space:pre-line;opacity:.9"; this.editorStatusElement=status; panel.appendChild(status);

    const fileInput=document.createElement("input"); fileInput.type="file"; fileInput.accept=".json,.txt,application/json,text/plain"; fileInput.style.display="none";
    fileInput.addEventListener("change",e=>{const file=e.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{this.loadEditorData(JSON.parse(String(reader.result)));}catch(err){this.editorSetStatus("Import failed: "+err.message);}};reader.readAsText(file);e.target.value="";});
    this.editorImportFileInput=fileInput; panel.appendChild(fileInput);

    const panelWrap=document.createElement("div");
    Object.assign(panelWrap.style,{position:"absolute",top:"12px",left:"12px",width:"330px",maxHeight:"calc(100vh - 24px)",pointerEvents:"none",transition:"transform .18s ease"});
    panel.style.maxHeight="calc(100vh - 24px)";
    panelWrap.appendChild(panel);
    const collapseTab=makeButton("◀",()=>{
      const collapsed=panelWrap.dataset.collapsed==="1";
      panelWrap.dataset.collapsed=collapsed?"0":"1";
      panelWrap.style.transform=collapsed?"translateX(0)":"translateX(-302px)";
      collapseTab.textContent=collapsed?"◀":"▶";
    });
    Object.assign(collapseTab.style,{position:"absolute",right:"-30px",top:"14px",width:"30px",height:"54px",padding:"0",borderRadius:"0 8px 8px 0",fontSize:"16px",pointerEvents:"auto",zIndex:"2"});
    panelWrap.appendChild(collapseTab);
    ui.appendChild(panelWrap);

    const right=document.createElement("div");
    Object.assign(right.style,{position:"absolute",left:"360px",top:"12px",width:"260px",padding:"10px",background:"rgba(10,10,10,.78)",borderRadius:"9px",pointerEvents:"none",fontSize:"12px"});
    right.innerHTML=`<b>Camera</b><br>W/A/S/D move • Q/E vertical<br>RMB look • MMB pan • Wheel zoom<br><br><b>Modes</b><br>1 Select • 2 Place • 3 Scale • 4 Rotate<br><br><b>Selection</b><br>Ctrl-click toggle • Shift-click range • Ctrl+A all<br>Scale: drag handles • hold X/Y/Z for one axis<br>Rotate: drag colored rings • 15° steps • Shift = smooth`;
    ui.appendChild(right);
    this.editorRightInfo=right;

    const placePanel=document.createElement("div");
    Object.assign(placePanel.style,{position:"absolute",right:"12px",top:"12px",width:"260px",padding:"10px",background:"rgba(10,10,10,.9)",border:"1px solid rgba(255,255,255,.3)",borderRadius:"10px",boxSizing:"border-box",pointerEvents:"auto",backdropFilter:"blur(8px)"});
    const placeTitle=document.createElement("div");placeTitle.textContent="PLACE MODE";Object.assign(placeTitle.style,{fontWeight:"bold",fontSize:"17px",marginBottom:"7px"});placePanel.appendChild(placeTitle);

    // Preview stays at the top; everything else is placed below it.
    placePanel.appendChild(paletteCanvas);
    placePanel.appendChild(paletteTitle);
    placePanel.appendChild(paletteCard);

    this.editorPlacePanel=placePanel;
    ui.appendChild(placePanel);
    placePanel.style.display=this.editorMode==="place"?"block":"none";

    const info=document.createElement("div"); Object.assign(info.style,{position:"absolute",right:"12px",bottom:"12px",padding:"8px 10px",background:"rgba(10,10,10,.78)",borderRadius:"8px",fontSize:"12px",pointerEvents:"none"}); this.editorSelectedInfo=info; ui.appendChild(info);

    document.body.appendChild(ui); this.editorUI=ui;
    this.editorAxisIndicator = null;
    this.editorUpdateModeButtons(); this.updateEditorRoleButtons();
  },

  createEditorPalettePreview() {
    this.disposeEditorPalettePreview();
    const canvas=this.editorPaletteCanvas; if(!canvas)return;
    const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2)); renderer.setSize(230,130,false);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    const scene=new THREE.Scene(); scene.background=new THREE.Color(0x111111);
    const camera=new THREE.PerspectiveCamera(35,230/130,.1,100); camera.position.set(4,3,5); camera.lookAt(0,0,0);
    scene.add(new THREE.AmbientLight(0xffffff,.7)); const light=new THREE.DirectionalLight(0xffffff,1.2); light.position.set(4,6,5); scene.add(light);
    this.editorPaletteRenderer=renderer; this.editorPaletteScene=scene; this.editorPaletteCamera=camera;
    const animate=()=>{if(!this.editorPaletteRenderer)return;this.editorPaletteAnimation+=.01;this.updateEditorPalettePreview();renderer.render(scene,camera);this._paletteRAF=requestAnimationFrame(animate);};
    animate();
  },

  disposeEditorPalettePreview() {
    if(this._paletteRAF)cancelAnimationFrame(this._paletteRAF); this._paletteRAF=null;
    if(this.editorPaletteScene){this.editorPaletteScene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose?.());else o.material.dispose?.();}});}
    this.editorPaletteRenderer?.dispose?.(); this.editorPaletteRenderer=null; this.editorPaletteScene=null; this.editorPaletteCamera=null;
  },

  setEditorPalettePreviewVisible(visible){
    if(this.editorPaletteCanvas)this.editorPaletteCanvas.style.display=visible?"block":"none";
  },

  updateEditorPalettePreview() {
    const scene=this.editorPaletteScene;if(!scene)return;
    while(scene.children.length>2){const o=scene.children.pop();if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose?.();}
    const role=this.editorPlacementRole; const mesh=new THREE.Mesh(new THREE.BoxGeometry(2.4,1.2,2.0),this.createEditorMaterial(role,false)); mesh.userData={w:2.4,h:1.2,d:2,side:this.editorPlacementSide||"x"}; scene.add(mesh); mesh.rotation.y=this.editorPaletteAnimation;
    if(role!=="normal"){
      const trigger=this.createEditorTriggerVisual(mesh,role,true); if(trigger)mesh.add(trigger);
    }
  },

  updateEditorRoleButtons(){for(const [r,b] of Object.entries(this.editorRoleButtons||{}))b.style.background=r===this.editorPlacementRole?"#3a6ea5":"#222";for(const [side,b] of Object.entries(this.editorGateSideButtons||{}))b.style.background=side===(this.editorPlacementSide||"x")?"#3a6ea5":"#222";},
  updateEditorAxisIndicator(){for(const [a,b] of Object.entries(this.editorAxisButtons||{}))b.style.background=a===this.editorAxis?"#3a6ea5":"#222";},

  editorUpdateModeButtons(){for(const [mode,b] of Object.entries(this.editorModeButtons||{}))b.style.background=mode===this.editorMode?"#3a6ea5":"#222";},
  editorSetStatus(message){if(this.editorStatusElement)this.editorStatusElement.textContent=message;},
  updateEditorStatus(){if(!this.isEditor())return;const count=this.editorSelectedObjects.length+(this.editorStartSelected?1:0);let t=this.editorMode==="place"?`PLACE: ${this.editorPlacementRole} block • click to place (Place stays active).`:this.editorMode==="scale"?`SCALE: drag handles • hold X/Y/Z for one-axis scaling.`:this.editorMode==="rotate"?`ROTATE: drag colored rings • 15° steps • Shift = smooth.`:count?`Selected ${count} object${count===1?"":"s"}.`:"SELECT: click a block or Start.";t+=`\nObjects: ${this.editorObjects.length} • Grid: ${this.editorGridVisible?"ON":"OFF"} • Snap: ${this.editorSnapEnabled?"ON":"OFF"} • Align: ${this.editorAutoAlign?"ON":"OFF"}`;if(this.editorLockedAxis)t+=` • ${this.editorLockedAxis.toUpperCase()} movement locked`;this.editorSetStatus(t);if(this.editorSelectedInfo)this.editorSelectedInfo.textContent=`${this.editorMode.toUpperCase()} • ${count} selected • ${this.editorObjects.length} blocks`;if(this.editorStartInfo)this.editorStartInfo.textContent=`Start: ${this.editorStart.x.toFixed(2)}, ${this.editorStart.y.toFixed(2)}, ${this.editorStart.z.toFixed(2)}${this.editorStartSelected?" • SELECTED":""}`;},

  createEditorGrid(){if(!this.isEditor())return;if(this.editorGrid?.parent)this.editorGrid.parent.remove(this.editorGrid);const divisions=Math.max(1,Math.round(this.editorGridSize/this.editorGridStep));this.editorGrid=new THREE.GridHelper(this.editorGridSize,divisions,0x888888,0x444444);this.editorGrid.position.y=0;this.editorGrid.visible=this.editorGridVisible;this.scene.add(this.editorGrid);},

  createEditorStartMarker(){this.removeEditorStartMarker();const g=new THREE.Group();g.userData={editorStart:true,editorOnly:true};const ring=new THREE.Mesh(new THREE.TorusGeometry(.65,.1,8,24),new THREE.MeshBasicMaterial({color:0x33ff66,depthTest:false}));ring.rotation.x=Math.PI/2;const stem=new THREE.Mesh(new THREE.ConeGeometry(.3,.8,4),new THREE.MeshBasicMaterial({color:0x33ff66,depthTest:false}));stem.position.y=.7;g.add(ring,stem);g.position.set(this.editorStart.x,this.editorStart.y,this.editorStart.z);this.scene.add(g);this.editorStartMarker=g;},
  updateEditorStartMarker(){if(!this.editorStartMarker)return;this.editorStartMarker.visible=!!this.editorShowMarkersThroughWalls;this.editorStartMarker.position.set(this.editorStart.x,this.editorStart.y,this.editorStart.z);this.editorStartMarker.scale.setScalar(this.editorStartSelected?1.2:1);},
  removeEditorStartMarker(){if(this.editorStartMarker?.parent)this.editorStartMarker.parent.remove(this.editorStartMarker);this.editorStartMarker?.traverse(o=>{o.geometry?.dispose?.();o.material?.dispose?.();});this.editorStartMarker=null;},

  createEditorMaterial(type="normal",ghost=false){const color=type==="checkpoint"?0x3399ff:type==="goal"?0x777777:0xc0c0c0;return new THREE.MeshStandardMaterial({color,emissive:type==="checkpoint"?0x1144aa:type==="goal"?0x222222:0x000000,transparent:ghost,opacity:ghost?.4:1,depthWrite:!ghost});},

  createEditorTriggerVisual(block,role,preview=false){
    if(role==="normal")return null;
    const group=new THREE.Group(); group.userData={editorTriggerVisual:true,role};
    const bw=block.userData?.w||block.geometry?.parameters?.width||1;
    const bd=block.userData?.d||block.geometry?.parameters?.depth||1;
    const bh=block.userData?.h||block.geometry?.parameters?.height||1;
    const h=3.5;
    const side=block.userData?.side||"x";
    // The old gate is a thin arch/portal: it spans the platform in one direction
    // and is only 0.5 blocks thick in the other.  It is a child of the platform,
    // so moving/scaling/rotating the platform carries the gate with it.
    const w=side==="z"?0.5:bw;
    const d=side==="z"?bd:0.5;
    const color=role==="checkpoint"?0x3399ff:0x777777;
    const fillMat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:role==="checkpoint"?.32:.38,depthWrite:false,depthTest:!this.editorShowMarkersThroughWalls,side:THREE.DoubleSide});
    const fill=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),fillMat);
    fill.position.y=bh/2+h/2;
    group.add(fill);
    const labelCanvas=document.createElement("canvas");labelCanvas.width=512;labelCanvas.height=128;
    const ctx=labelCanvas.getContext("2d");ctx.clearRect(0,0,512,128);ctx.fillStyle="white";ctx.font="bold 56px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(role.toUpperCase(),256,64);
    const tex=new THREE.CanvasTexture(labelCanvas);const sm=new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false});
    const label=new THREE.Sprite(sm);label.scale.set(3.5,.9,1);label.position.y=h+.3;label.visible=this.editorShowTriggers;group.add(label);
    group.userData.label=label;group.userData.fill=fill;group.userData.side=side;
    return group;
  },

  updateEditorRoleVisual(block){
    if(!block)return; if(block.userData.roleVisual){block.remove(block.userData.roleVisual);block.userData.roleVisual.traverse(o=>{o.geometry?.dispose?.();o.material?.dispose?.();});block.userData.roleVisual=null;}
    const role=block.userData.type||"normal"; if(role!=="normal"){const visual=this.createEditorTriggerVisual(block,role);if(visual){block.add(visual);block.userData.roleVisual=visual;}}
  },
  updateAllEditorRoleVisuals(){for(const o of this.editorObjects)this.updateEditorRoleLabel(o);},
  updateEditorRoleLabel(block){const v=block.userData?.roleVisual;if(v?.userData?.label)v.userData.label.visible=this.editorShowTriggers && this.editorShowMarkersThroughWalls;v?.traverse?.(o=>{if(o.material&&"depthTest" in o.material)o.material.depthTest=!this.editorShowMarkersThroughWalls;});},

  makeEditorMesh(data){
    const role=(data.type==="checkpoint"||data.type==="goal")?data.type:"normal";
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(Math.max(.25,data.w||1),Math.max(.25,data.h||1),Math.max(.25,data.d||1)),this.createEditorMaterial(role,false));
    mesh.position.set(Number(data.x)||0,Number(data.y)||0,Number(data.z)||0);mesh.rotation.set(Number(data.rotation?.x)||0,Number(data.rotation?.y)||0,Number(data.rotation?.z)||0);
    mesh.userData={editorObject:true,type:role,w:Math.max(.25,data.w||1),h:Math.max(.25,data.h||1),d:Math.max(.25,data.d||1),side:data.side==="z"?"z":"x",groupId:Number(data.groupId)||null};
    mesh.castShadow=true;mesh.receiveShadow=true;this.scene.add(mesh);this.editorObjects.push(mesh);this.updateEditorRoleVisual(mesh);return mesh;
  },

  syncEditorFromCurrentLevel(){if(!this.isEditor())return;const source=this.activeCustomData?.platforms||this.activeCustomData;for(const o of this.editorObjects.slice())this.removeEditorObject(o);this.editorObjects=[];if(Array.isArray(source))for(const d of source){if(!d||typeof d!=="object")continue;this.makeEditorMesh({x:Number(d.x)||0,y:Number(d.y)||0,z:Number(d.z)||0,w:Number(d.w)||1,h:Number(d.h)||1,d:Number(d.d)||1,type:d.type||"normal",side:d.side||"x",rotation:d.rotation||{}});}if(this.activeCustomData?.start)this.editorStart={x:Number(this.activeCustomData.start.x)||0,y:Number(this.activeCustomData.start.y)||2,z:Number(this.activeCustomData.start.z)||0};this.updateEditorStartMarker();this.updateEditorSelectionUI();},

  loadEditorData(raw){let data=raw;if(Array.isArray(data))data={name:"Imported Level",platforms:data};if(!data||typeof data!=="object")throw new Error("No level data found.");const platforms=Array.isArray(data.platforms)?data.platforms:[];this.activeCustomData={name:data.name||"Imported Level",start:data.start||{x:0,y:2,z:0},platforms:platforms};this.editorLevelName=this.activeCustomData.name;this.editorStart={x:Number(data.start?.x)||0,y:Number(data.start?.y)||2,z:Number(data.start?.z)||0};for(const o of this.editorObjects.slice())this.removeEditorObject(o);this.editorObjects=[];for(const d of platforms){if(!d||typeof d!=="object")continue;this.makeEditorMesh({x:Number(d.x)||0,y:Number(d.y)||0,z:Number(d.z)||0,w:Number(d.w)||1,h:Number(d.h)||1,d:Number(d.d)||1,type:d.type||"normal",side:d.side||"x",rotation:d.rotation||{}});}this.activeLevelStart={...this.editorStart};this.clearEditorSelection();this.updateEditorStartMarker();this.editorResetHistory();this.editorRecordHistory("Import level");this.editorSetStatus("Imported level successfully.");},

  getEditorLevelData(){return{name:this.editorLevelName||"Untitled Level",start:{x:Number(this.editorStart.x.toFixed(2)),y:Number(this.editorStart.y.toFixed(2)),z:Number(this.editorStart.z.toFixed(2))},platforms:this.editorObjects.map(o=>({x:Number(o.position.x.toFixed(2)),y:Number(o.position.y.toFixed(2)),z:Number(o.position.z.toFixed(2)),w:Number((o.userData.w||1).toFixed(2)),h:Number((o.userData.h||1).toFixed(2)),d:Number((o.userData.d||1).toFixed(2)),rotation:{x:Number(o.rotation.x.toFixed(4)),y:Number(o.rotation.y.toFixed(4)),z:Number(o.rotation.z.toFixed(4))},type:o.userData.type||"normal",side:o.userData.side||"x",groupId:o.userData.groupId||null}))};},

  exportEditorLevel(){const json=JSON.stringify(this.getEditorLevelData(),null,2);const blob=new Blob([json],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`${(this.editorLevelName||"custom_level").replace(/[^a-z0-9_-]+/gi,"_")}.json`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);this.editorSetStatus("Level exported.");},

  playEditorLevel(){
    const data=JSON.parse(JSON.stringify(this.getEditorLevelData()));
    this.editorSavedBeforePlay=data;this.editorReturnState={levelName:this.editorLevelName,start:{...this.editorStart}};
    this.activeCustomData=data;this.customLevels=[data];this.currentCustomLevelIndex=0;this.isCustomLevel=true;this.closeEditorUI();this.startGame();
  },

  returnToEditorFromPlay(){
    const data=this.editorSavedBeforePlay;if(!data)return;
    this.hideBackToEditorButton();
    this.state="EDITOR";this.isCustomLevel=true;this.activeCustomData=JSON.parse(JSON.stringify(data));this.editorLevelName=data.name||"Untitled Level";this.editorStart={...(data.start||{x:0,y:2,z:0})};
    this.hidePlayerCharacter();this.clearCurrentLevel();this.editorObjects=[];this.editorSelectedObjects=[];this.editorSelected=null;this.editorStartSelected=false;this.editorLockedAxis=null;this.editorInitialized=true;this.createEditorUI();this.createEditorGrid();this.createEditorStartMarker();this.syncEditorFromCurrentLevel();
    if(this.camera){const horizontal=Math.cos(this.editorCameraPitch)*this.editorCameraDistance;const vertical=Math.sin(this.editorCameraPitch)*this.editorCameraDistance;this.camera.position.set(Math.sin(this.editorCameraYaw)*horizontal,vertical,Math.cos(this.editorCameraYaw)*horizontal);}
    this.updateEditorCamera(true);this.editorResetHistory();this.editorRecordHistory("Return to editor");
    const pm=document.getElementById("pauseMenu");if(pm){pm.classList.add("hidden");pm.classList.remove("visible");}
  },

  ensureEditorPreview(force=false){if(this.editorMode!=="place")return;if(this.editorPreview&&!force)return;this.removeEditorPreview();const role=this.editorPlacementRole;const mesh=new THREE.Mesh(new THREE.BoxGeometry(2,1,2),this.createEditorMaterial(role,true));mesh.userData={editorOnly:true,type:role,w:2,h:1,d:2,side:this.editorPlacementSide||"x"};if(role!=="normal"){const gate=this.createEditorTriggerVisual(mesh,role,true);if(gate)mesh.add(gate);}this.editorPreview=mesh;this.scene.add(mesh);this.updateEditorPreviewFromPointer();},
  removeEditorPreview(){if(this.editorPreview?.parent)this.editorPreview.parent.remove(this.editorPreview);this.editorPreview?.geometry?.dispose?.();this.editorPreview?.material?.dispose?.();this.editorPreview=null;},

  getEditorPlacementPoint(clientX,clientY){if(!this.camera||!this.isEditor())return null;const rect=this.renderer.domElement.getBoundingClientRect();this.editorPointer.x=((clientX-rect.left)/rect.width)*2-1;this.editorPointer.y=-((clientY-rect.top)/rect.height)*2+1;this.editorRaycaster.setFromCamera(this.editorPointer,this.camera);const editable=this.editorObjects.filter(o=>o!==this.editorPreview);const hits=this.editorRaycaster.intersectObjects(editable,false);if(hits.length){const hit=hits[0];const box=new THREE.Box3().setFromObject(hit.object);return{x:hit.point.x,y:box.max.y,z:hit.point.z};}const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),point=new THREE.Vector3();if(this.editorRaycaster.ray.intersectPlane(plane,point))return{x:point.x,y:0,z:point.z};return null;},
  editorSnap(value){if(!this.editorSnapEnabled||this.editorShiftHeld)return value;const step=Math.max(.25,this.editorGridStep);return Math.round(value/step)*step;},
  updateEditorPreviewFromPointer(){
    if(!this.editorPreview||!this.isEditor())return;
    const p=this.getEditorPlacementPoint(this.editorPointerX,this.editorPointerY);
    if(!p)return;
    const h=this.editorPreview.userData.h||1;
    this.editorPreview.position.set(this.editorShiftHeld?p.x:this.editorSnap(p.x),p.y+h/2,this.editorShiftHeld?p.z:this.editorSnap(p.z));
    if(this.editorAutoAlign)this.autoAlignObjectToNearbyBlocks(this.editorPreview);
  },

  editorPlaceAt(clientX,clientY){
    const raw=this.getEditorPlacementPoint(clientX,clientY);
    if(!raw)return;
    const w=2,h=1,d=2;
    const mesh=this.makeEditorMesh({x:this.editorSnap(raw.x),y:raw.y+h/2,z:this.editorSnap(raw.z),w,h,d,type:this.editorPlacementRole,side:this.editorPlacementSide||"x",rotation:{x:0,y:0,z:0}});
    if(this.editorAutoAlign)this.autoAlignObjectToNearbyBlocks(mesh);
    this.selectEditorObject(mesh,{additive:false});
    this.editorRecordHistory("Place block");
    this.updateEditorStatus();
  },

  clearEditorSelection(){this.editorSelectedObjects=[];this.editorSelected=null;this.editorStartSelected=false;this.editorSelectionAnchor=null;this.removeEditorSelection();this.updateEditorAxisLockGuide();this.updateEditorSelectionUI();this.updateEditorStatus();},

  selectEditorObject(obj,options={}){if(!obj||!obj.userData?.editorObject)return;const additive=options.additive===true;const groupId=obj.userData.groupId||null;if(groupId){const members=this.editorObjects.filter(o=>o.userData?.groupId===groupId);if(members.length>1){if(!additive)this.editorSelectedObjects=[];const already=this.editorSelectedObjects.includes(obj);if(additive&&already){this.editorSelectedObjects=this.editorSelectedObjects.filter(o=>!members.includes(o));}else{for(const m of members)if(!this.editorSelectedObjects.includes(m))this.editorSelectedObjects.push(m);}this.editorSelected=this.editorSelectedObjects.at(-1)||null;this.editorStartSelected=false;this.editorSelectionAnchor=this.editorObjects.indexOf(obj);this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorStatus();return;}}if(!additive)this.editorSelectedObjects=[];if(!this.editorSelectedObjects.includes(obj))this.editorSelectedObjects.push(obj);else if(additive)this.editorSelectedObjects=this.editorSelectedObjects.filter(o=>o!==obj);this.editorSelected=this.editorSelectedObjects.at(-1)||null;this.editorStartSelected=false;this.editorSelectionAnchor=this.editorObjects.indexOf(obj);this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorStatus();},

  selectEditorStart(additive=false){if(!additive){this.editorSelectedObjects=[];this.editorSelected=null;}this.editorStartSelected=additive?!this.editorStartSelected:true;this.updateEditorStartMarker();this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorStatus();},

  selectEditorRange(obj){const index=this.editorObjects.indexOf(obj);if(index<0)return;const anchor=this.editorSelectionAnchor??index;const lo=Math.min(anchor,index),hi=Math.max(anchor,index);this.editorSelectedObjects=this.editorObjects.slice(lo,hi+1);this.editorSelected=this.editorSelectedObjects[this.editorSelectedObjects.length-1]||null;this.editorStartSelected=false;this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorStatus();},

  removeEditorSelection(){if(this.editorSelectionFrame?.parent)this.editorSelectionFrame.parent.remove(this.editorSelectionFrame);if(this.editorSelectionHandleGroup?.parent)this.editorSelectionHandleGroup.parent.remove(this.editorSelectionHandleGroup);this.editorSelectionFrame=null;this.editorSelectionHandleGroup=null;this.editorSelectionHandles=[];},

  getEditorSelectionBox(){const box=new THREE.Box3();let has=false;for(const o of this.editorSelectedObjects){if(!o?.parent)continue;box.expandByObject(o);has=true;}if(this.editorStartSelected){const p=this.editorStart;box.expandByPoint(new THREE.Vector3(p.x-.45,p.y-.45,p.z-.45));box.expandByPoint(new THREE.Vector3(p.x+.45,p.y+.45,p.z+.45));has=true;}return has?box:null;},

  updateEditorSelectionHelper(){
    this.removeEditorSelection();
    const box=this.getEditorSelectionBox();
    if(!box)return;
    const min=box.min,max=box.max;
    const cx=(min.x+max.x)/2, cy=(min.y+max.y)/2, cz=(min.z+max.z)/2;
    const pts=[
      new THREE.Vector3(min.x,min.y,min.z),new THREE.Vector3(max.x,min.y,min.z),
      new THREE.Vector3(max.x,max.y,min.z),new THREE.Vector3(min.x,max.y,min.z),
      new THREE.Vector3(min.x,min.y,max.z),new THREE.Vector3(max.x,min.y,max.z),
      new THREE.Vector3(max.x,max.y,max.z),new THREE.Vector3(min.x,max.y,max.z)
    ];
    const edges=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    const pos=[];
    for(const [a,b] of edges)pos.push(pts[a].x,pts[a].y,pts[a].z,pts[b].x,pts[b].y,pts[b].z);
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    const line=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0x3388ff,depthTest:false,depthWrite:false}));
    line.renderOrder=9997;this.scene.add(line);this.editorSelectionFrame=line;

    const group=new THREE.Group();group.renderOrder=9998;
    const handles=[];
    const add=(position,type,axis=null,axes=null)=>handles.push({position:position.clone(),type,axis,axes});

    if(this.editorMode === "scale") {
      const corners=[
        [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
      ];
      corners.forEach(c=>add(new THREE.Vector3(c[0]<0?min.x:max.x,c[1]<0?min.y:max.y,c[2]<0?min.z:max.z),"corner",null,["x","y","z"]));
      const edgeDefs=[
        [[0,1],"z"],[[1,2],"x"],[[2,3],"z"],[[3,0],"x"],
        [[4,5],"z"],[[5,6],"x"],[[6,7],"z"],[[7,4],"x"],
        [[0,4],"y"],[[1,5],"y"],[[2,6],"y"],[[3,7],"y"]
      ];
      edgeDefs.forEach(([pair,axis])=>{
        const a=pts[pair[0]],b=pts[pair[1]],mid=a.clone().add(b).multiplyScalar(.5);
        const dims=axis==="x"?["y","z"]:axis==="y"?["x","z"]:["x","y"];
        add(mid,"edge",axis,dims);
      });
      add(new THREE.Vector3(cx,min.y,cz),"face","y",["y"]);
      add(new THREE.Vector3(cx,max.y,cz),"face","y",["y"]);
      add(new THREE.Vector3(min.x,cy,cz),"face","x",["x"]);
      add(new THREE.Vector3(max.x,cy,cz),"face","x",["x"]);
      add(new THREE.Vector3(cx,cy,min.z),"face","z",["z"]);
      add(new THREE.Vector3(cx,cy,max.z),"face","z",["z"]);
      add(new THREE.Vector3(cx,cy,cz),"scale",null,["x","y","z"]);

      handles.forEach((h,i)=>{
        const size=h.type==="scale"?.30:h.type==="corner"?.24:.19;
        const mat=new THREE.MeshBasicMaterial({color:h.type==="scale"?0xffffff:(h.axis==="x"?0xff4444:h.axis==="y"?0x44dd66:h.axis==="z"?0x4488ff:0x3388ff),depthTest:false,depthWrite:false});
        const mesh=new THREE.Mesh(new THREE.BoxGeometry(size,size,size),mat);
        mesh.position.copy(h.position);
        mesh.userData={editorResizeHandle:true,index:i,type:h.type,axis:h.axis,axes:h.axes,position:h.position.clone()};
        group.add(mesh);this.editorSelectionHandles.push(mesh);
      });
      this.updateEditorScaleHandleVisibility();
    } else if(this.editorMode === "rotate") {
      const radius=Math.max(.8,Math.min(3.0,Math.max(max.x-min.x,max.y-min.y,max.z-min.z)*.65));
      const ringDefs=[
        ["x",0xff4444,new THREE.Euler(0,Math.PI/2,0)],
        ["y",0x44dd66,new THREE.Euler(Math.PI/2,0,0)],
        ["z",0x4488ff,new THREE.Euler(0,0,0)]
      ];
      for(const [axis,color,euler] of ringDefs){
        const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.035,8,64),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.98,depthTest:false,depthWrite:false}));
        ring.position.set(cx,cy,cz); ring.rotation.copy(euler);
        ring.renderOrder=10000;
        ring.frustumCulled=false;
        ring.userData={editorRotateHandle:true,axis,radius,tube:.035};
        group.add(ring);this.editorSelectionHandles.push(ring);
      }
      const center=new THREE.Mesh(new THREE.SphereGeometry(.12,12,8),new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false,depthWrite:false}));
      center.position.set(cx,cy,cz); center.userData={editorRotateHandle:true,axis:null};group.add(center);this.editorSelectionHandles.push(center);
      this.updateEditorRotationHandleAppearance(this.editorDrag?.type==="rotate"?this.editorDrag.axis:null);
    }

    if(this.editorSelectionHandles.length){this.scene.add(group);this.editorSelectionHandleGroup=group;}
    this.updateEditorAxisLockGuide();
  },

  updateEditorScaleHandleVisibility(){
    const axis=this.getEditorHeldAxis();
    for(const h of this.editorSelectionHandles){
      if(!h.userData?.editorResizeHandle)continue;
      const axes=h.userData.axes||[];
      h.visible=!axis || (h.userData.type==="scale" || axes.includes(axis));
    }
  },

  updateEditorSelectionUI(){const obj=this.editorSelectedObjects.length===1?this.editorSelectedObjects[0]:null;const selectionKey=obj?.uuid||"none";if(this.editorDirectionalScaleSelectionKey!==selectionKey){this.editorDirectionalScaleSelectionKey=selectionKey;this.editorDirectionalScaleValues={};}const f=this.editorFields||{};const vals=this.editorStartSelected&&!obj?{x:this.editorStart.x,y:this.editorStart.y,z:this.editorStart.z,w:1,h:1,d:1,rx:0,ry:0,rz:0}:obj?{x:obj.position.x,y:obj.position.y,z:obj.position.z,w:obj.userData.w,h:obj.userData.h,d:obj.userData.d,rx:THREE.MathUtils.radToDeg(obj.rotation.x),ry:THREE.MathUtils.radToDeg(obj.rotation.y),rz:THREE.MathUtils.radToDeg(obj.rotation.z)}:{x:0,y:0,z:0,w:1,h:1,d:1,rx:0,ry:0,rz:0};for(const[k,input]of Object.entries(f))input.value=Number(vals[k]??0).toFixed(k.startsWith("r")?1:2);if(this.editorDirectionalFields){for(const key of Object.keys(this.editorDirectionalFields))this.editorDirectionalFields[key].value=Number(this.editorDirectionalScaleValues[key]||0).toFixed(2);}for(const [role,b] of Object.entries(this.editorInspectorRoleButtons||{}))b.style.background=obj&&obj.userData.type===role?"#3a6ea5":"#222";if(this.editorLevelNameField)this.editorLevelNameField.value=this.editorLevelName||"Untitled Level";},

  editorFieldChanged(key,value){if(!Number.isFinite(value))return;const objs=this.editorSelectedObjects;if(this.editorStartSelected&&!objs.length&&(key==="x"||key==="y"||key==="z")){this.editorStart[key]=value;this.updateEditorStartMarker();this.editorRecordHistory("Edit start");return;}if(!objs.length)return;if(key==="x"||key==="y"||key==="z"){const base=objs[0].position[key];const delta=value-base;for(const o of objs)o.position[key]+=delta;if(this.editorStartSelected)this.editorStart[key]+=delta;}else if(key==="w"||key==="h"||key==="d"){const base=objs[0].userData[key]||1;const factor=Math.max(.05,value/base);this.scaleEditorSelection(factor,key);}else if(key.startsWith("r")){const axis=key[1];const target=THREE.MathUtils.degToRad(value);const delta=target-objs[0].rotation[axis];for(const o of objs)o.rotation[axis]+=delta;}this.updateEditorAllGeometry();this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.editorRecordHistory("Edit fields");},

  scaleEditorSelection(factor,axis){const center=this.getEditorSelectionBox()?.getCenter(new THREE.Vector3());if(!center)return;for(const o of this.editorSelectedObjects){o.position.sub(center).multiplyScalar(factor).add(center);o.userData.w=Math.max(.25,o.userData.w*(axis==="w"?factor:1));o.userData.h=Math.max(.25,o.userData.h*(axis==="h"?factor:1));o.userData.d=Math.max(.25,o.userData.d*(axis==="d"?factor:1));}this.updateEditorAllGeometry();},
  resizeEditorSelectionFromHandle(handleIndex,clientX,clientY){
    const drag=this.editorDrag;if(!drag?.startBox||!this.editorSelectedObjects.length)return;
    const handle=drag.handleMeta;if(!handle)return;
    const box=drag.startBox,min=box.min,max=box.max;
    const startSize={x:Math.max(.25,max.x-min.x),y:Math.max(.25,max.y-min.y),z:Math.max(.25,max.z-min.z)};
    const startCenter=box.getCenter(new THREE.Vector3());

    const rect=this.renderer.domElement.getBoundingClientRect();
    const project=(v)=>{
      const p=v.clone().project(this.camera);
      return new THREE.Vector2(
        rect.left+(p.x+1)*.5*rect.width,
        rect.top+(1-p.y)*.5*rect.height
      );
    };
    const mouse=new THREE.Vector2(clientX,clientY);
    const startMouse=new THREE.Vector2(drag.startX,drag.startY);
    const mouseDelta=mouse.clone().sub(startMouse);

    const axisVector=(axis)=>axis==="x"?new THREE.Vector3(1,0,0):axis==="y"?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);

    // Convert a world-space direction into the amount the mouse has moved
    // along that direction on screen. This is deliberately based on the
    // ORIGINAL handle position, so dragging never feeds the transformed
    // geometry back into the mouse calculation.
    const screenAmountForWorldDirection=(worldDirection)=>{
      const dir=worldDirection.clone();
      const len=dir.length();
      if(len<1e-8)return 0;
      dir.multiplyScalar(1/len);
      const a=project(startCenter);
      const b=project(startCenter.clone().add(dir));
      const screenDir=b.sub(a);
      const pixelsPerWorld=screenDir.length();
      if(pixelsPerWorld<1e-4)return 0;
      screenDir.multiplyScalar(1/pixelsPerWorld);
      return mouseDelta.dot(screenDir)/pixelsPerWorld*len;
    };

    // Build the direction pointing OUT from the center toward a handle.
    // Face handles therefore have one outward axis; edge handles have the
    // two outward axes of that edge. This is the same direction the user
    // visually folds/pulls the handle.
    const outwardSign=(axis)=>handle.position[axis]>=startCenter[axis]?1:-1;
    const outwardDirectionForAxes=(axes)=>{
      const v=new THREE.Vector3();
      for(const axis of axes||[])v.add(axisVector(axis).multiplyScalar(outwardSign(axis)));
      return v;
    };

    const applyDimensions=(newSize,anchor)=>{
      const sx=newSize.x/startSize.x,sy=newSize.y/startSize.y,sz=newSize.z/startSize.z;
      for(const item of drag.startObjects){
        const o=item.o;
        o.position.set(
          anchor.x+(item.x-anchor.x)*sx,
          anchor.y+(item.y-anchor.y)*sy,
          anchor.z+(item.z-anchor.z)*sz
        );
        o.userData.w=Math.max(.25,item.w*sx);
        o.userData.h=Math.max(.25,item.h*sy);
        o.userData.d=Math.max(.25,item.d*sz);
      }
    };

    const anchorFor=(axis,positive)=>{
      const a=startCenter.clone();
      a[axis]=positive
        ? (axis==="x"?min.x:axis==="y"?min.y:min.z)
        : (axis==="x"?max.x:axis==="y"?max.y:max.z);
      return a;
    };

    let newSize={...startSize};
    let anchor=startCenter.clone();
    const heldAxis=this.getEditorHeldAxis();

    if(heldAxis){
      // X/Y/Z constrains the scale to exactly one world axis. The selected
      // handle still determines which side stays fixed.
      const positive=outwardSign(heldAxis)>0;
      const amount=screenAmountForWorldDirection(axisVector(heldAxis).multiplyScalar(positive?1:-1));
      newSize[heldAxis]=Math.max(.25,startSize[heldAxis]+amount);
      anchor=anchorFor(heldAxis,positive);
      applyDimensions(newSize,anchor);
    }else if(handle.type==="scale"){
      // Center handle = uniform scaling from the selection center.
      const radial=project(startCenter).sub(startMouse);
      const amount=mouseDelta.dot(radial.lengthSq()>1e-8?radial.normalize():new THREE.Vector2(0,-1))*Math.max(.001,this.editorCameraDistance*.0025);
      const base=Math.max(startSize.x,startSize.y,startSize.z,1);
      const factor=Math.max(.05,1+amount/base);
      newSize={x:startSize.x*factor,y:startSize.y*factor,z:startSize.z*factor};
      applyDimensions(newSize,startCenter);
    }else if(handle.type==="face"){
      // Face-center handles scale ONLY their face axis, straight outward.
      const axis=handle.axis;
      const positive=outwardSign(axis)>0;
      const outward=axisVector(axis).multiplyScalar(positive?1:-1);
      const amount=screenAmountForWorldDirection(outward);
      newSize[axis]=Math.max(.25,startSize[axis]+amount);
      anchor=anchorFor(axis,positive);
      applyDimensions(newSize,anchor);
    }else if(handle.type==="edge"){
      // Edge-center handles pull the edge diagonally outward. The two axes
      // that form the edge change together, while the opposite edge/corner
      // stays fixed. Use a ray/plane intersection rather than screen-axis
      // projection so the handle still works when one axis is nearly edge-on.
      const axes=handle.axes||[];
      if(axes.length){
        const outward=outwardDirectionForAxes(axes).normalize();
        const view=new THREE.Vector3();
        this.camera.getWorldDirection(view).normalize();
        let planeNormal=new THREE.Vector3().crossVectors(outward,view);
        if(planeNormal.lengthSq()<1e-8){
          const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion).normalize();
          planeNormal.crossVectors(outward,right);
        }
        if(planeNormal.lengthSq()>1e-8){
          planeNormal.normalize();
          const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(planeNormal,startCenter);
          const ray=this.editorGetRay(clientX,clientY);
          const startRay=this.editorGetRay(drag.startX,drag.startY);
          const hit=new THREE.Vector3(),startHit=new THREE.Vector3();
          if(ray&&startRay&&ray.intersectPlane(plane,hit)&&startRay.intersectPlane(plane,startHit)){
            const amount=hit.clone().sub(startHit).dot(outward);
            for(const axis of axes)newSize[axis]=Math.max(.25,startSize[axis]+amount);
            anchor=startCenter.clone();
            for(const axis of axes){
              const positive=outwardSign(axis)>0;
              anchor[axis]=positive
                ? (axis==="x"?min.x:axis==="y"?min.y:min.z)
                : (axis==="x"?max.x:axis==="y"?max.y:max.z);
            }
            applyDimensions(newSize,anchor);
          }
        }
      }
    }else if(handle.type==="corner"){
      // Corners scale uniformly. Use the mouse movement toward the projected
      // corner so diagonal camera angles do not make one axis dominate.
      const radial=project(handle.position).sub(project(startCenter));
      let amount=0;
      if(radial.lengthSq()>1e-8){
        radial.normalize();
        amount=mouseDelta.dot(radial)*Math.max(.001,this.editorCameraDistance*.0025);
      }
      const base=Math.max(startSize.x,startSize.y,startSize.z,1);
      const factor=Math.max(.05,1+amount/base);
      newSize={x:startSize.x*factor,y:startSize.y*factor,z:startSize.z*factor};
      anchor.set(
        handle.position.x>=startCenter.x?min.x:max.x,
        handle.position.y>=startCenter.y?min.y:max.y,
        handle.position.z>=startCenter.z?min.z:max.z
      );
      applyDimensions(newSize,anchor);
    }

    // Snap the CHANGE in size, not the absolute size. This preserves an
    // object's starting dimensions and prevents flickering around grid lines.
    if(this.editorSnapEnabled&&!this.editorShiftHeld){
      const step=Math.max(.25,this.editorGridStep);
      const snapDelta=(raw,start)=>Math.max(.25,start+Math.round((raw-start)/step)*step);
      const snapped={x:snapDelta(newSize.x,startSize.x),y:snapDelta(newSize.y,startSize.y),z:snapDelta(newSize.z,startSize.z)};
      applyDimensions(snapped,anchor);
      newSize=snapped;
    }
    this.updateEditorAllGeometry();this.updateEditorSelectionHelper();this.editorTransformChanged=true;
    if(this.editorMode==="scale"&&this.getEditorHeldAxis())this.updateEditorScaleHandleVisibility();
  },

  editorGetRay(clientX,clientY){
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.editorPointer.x=((clientX-rect.left)/rect.width)*2-1;
    this.editorPointer.y=-((clientY-rect.top)/rect.height)*2+1;
    this.editorRaycaster.setFromCamera(this.editorPointer,this.camera);
    return this.editorRaycaster.ray.clone();
  },

  updateEditorAllGeometry(){for(const o of this.editorObjects){const w=o.userData.w,h=o.userData.h,d=o.userData.d;const old=o.geometry;o.geometry=this.applyConsistentBoxUVs(new THREE.BoxGeometry(w,h,d),w,h,d);old?.dispose?.();this.updateEditorRoleVisual(o);}},

  rotateSelected(){const objs=this.editorSelectedObjects;if(!objs.length)return;const axis=this.editorAxis;for(const o of objs)o.rotation[axis]+=Math.PI/2;this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.editorRecordHistory("Rotate");},
  duplicateSelected(){const clones=[];for(const o of this.editorSelectedObjects){const c=this.makeEditorMesh({x:o.position.x+this.editorGridStep,y:o.position.y,z:o.position.z,w:o.userData.w,h:o.userData.h,d:o.userData.d,type:o.userData.type,side:o.userData.side||"x",rotation:{x:o.rotation.x,y:o.rotation.y,z:o.rotation.z}});clones.push(c);}if(clones.length){this.editorSelectedObjects=clones;this.editorSelected=clones[clones.length-1];this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.editorRecordHistory("Duplicate");}},
  deleteSelected(){if(this.editorStartSelected&&!this.editorSelectedObjects.length){this.editorStartSelected=false;this.updateEditorStartMarker();this.editorRecordHistory("Delete start");return;}for(const o of this.editorSelectedObjects.slice())this.removeEditorObject(o);this.clearEditorSelection();this.editorRecordHistory("Delete");},
  removeEditorObject(obj){if(!obj)return;const i=this.editorObjects.indexOf(obj);if(i>=0)this.editorObjects.splice(i,1);if(this.editorSelectedObjects)this.editorSelectedObjects=this.editorSelectedObjects.filter(o=>o!==obj);if(obj.parent)obj.parent.remove(obj);obj.traverse(o=>{if(o!==obj){o.geometry?.dispose?.();o.material?.dispose?.();}});obj.geometry?.dispose?.();obj.material?.dispose?.();},

  getEditorHeldAxis(){
    // Plain X/Y/Z is a temporary one-axis constraint used while the key is held.
    if(this.editorHeldTransformKeys.x)return "x";
    if(this.editorHeldTransformKeys.y)return "y";
    if(this.editorHeldTransformKeys.z)return "z";
    return null;
  },

  getEditorMovementLockAxis(){
    // Shift+X/Y/Z is a persistent movement lock: that world axis is FROZEN
    // until the same Shift+axis shortcut is pressed again.
    return this.editorLockedAxis||null;
  },

  toggleEditorAxisLock(axis){
    this.editorLockedAxis=this.editorLockedAxis===axis?null:axis;
    this.editorHeldTransformKeys.x=false;
    this.editorHeldTransformKeys.y=false;
    this.editorHeldTransformKeys.z=false;
    this.updateEditorAxisLockGuide();
    this.updateEditorScaleHandleVisibility?.();
    this.updateEditorSelectionHelper();
    this.updateEditorStatus();
  },

  removeEditorAxisLockGuide(){
    if(this.editorAxisLockGuide){
      this.scene.remove(this.editorAxisLockGuide);
      this.editorAxisLockGuide.traverse(o=>{o.geometry?.dispose?.();o.material?.dispose?.();});
      this.editorAxisLockGuide=null;
    }
  },

  updateEditorAxisLockGuide(){
    this.removeEditorAxisLockGuide();
    const axis=this.editorLockedAxis;
    if(!axis)return;
    let box=null;
    if(this.editorSelectedObjects.length)box=this.getEditorSelectionBox();
    else if(this.editorStartSelected){
      const p=this.editorStart;
      box=new THREE.Box3(new THREE.Vector3(p.x-.6,p.y-.05,p.z-.6),new THREE.Vector3(p.x+.6,p.y+.05,p.z+.6));
    }
    if(!box)return;

    const group=new THREE.Group();
    group.userData.editorOnly=true;
    const color=axis==="x"?0xff4444:axis==="y"?0x35e66a:0x4488ff;
    const step=Math.max(.25,this.editorGridStep);
    const eps=.002;

    const makePlaneGrid=(planeAxis,fixed,loA,hiA,loB,hiB)=>{
      const positions=[];
      const countA=Math.max(1,Math.ceil((hiA-loA)/step));
      const countB=Math.max(1,Math.ceil((hiB-loB)/step));
      const add=(a,b,c,d)=>{
        if(planeAxis==="x"){
          positions.push(fixed,a,b,fixed,c,d);
        }else if(planeAxis==="y"){
          positions.push(a,fixed,b,c,fixed,d);
        }else{
          positions.push(a,b,fixed,c,d,fixed);
        }
      };
      for(let i=0;i<=countA;i++){
        const a=loA+(hiA-loA)*(i/countA);
        add(a,loB,a,hiB);
      }
      for(let i=0;i<=countB;i++){
        const b=loB+(hiB-loB)*(i/countB);
        if(planeAxis==="x") positions.push(fixed,loA,b,fixed,hiA,b);
        else if(planeAxis==="y") positions.push(loA,fixed,b,hiA,fixed,b);
        else positions.push(loA,b,fixed,hiA,b,fixed);
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
      const mat=new THREE.LineBasicMaterial({color,transparent:true,opacity:.72,depthTest:false,depthWrite:false});
      const lines=new THREE.LineSegments(geo,mat);
      lines.renderOrder=10001;
      return lines;
    };

    if(axis==="y"){
      // Exactly coincident with the top and bottom faces, with the grid size
      // following the selected block's current X/Z dimensions.
      group.add(
        makePlaneGrid("y",box.min.y-eps,box.min.x,box.max.x,box.min.z,box.max.z),
        makePlaneGrid("y",box.max.y+eps,box.min.x,box.max.x,box.min.z,box.max.z)
      );
    }else if(axis==="x"){
      group.add(
        makePlaneGrid("x",box.min.x-eps,box.min.y,box.max.y,box.min.z,box.max.z),
        makePlaneGrid("x",box.max.x+eps,box.min.y,box.max.y,box.min.z,box.max.z)
      );
    }else{
      group.add(
        makePlaneGrid("z",box.min.z-eps,box.min.x,box.max.x,box.min.y,box.max.y),
        makePlaneGrid("z",box.max.z+eps,box.min.x,box.max.x,box.min.y,box.max.y)
      );
    }
    this.scene.add(group);
    this.editorAxisLockGuide=group;
  },
  removeEditorAxisConstraintRay(){
    if(this.editorAxisConstraintRay){
      this.scene.remove(this.editorAxisConstraintRay);
      this.editorAxisConstraintRay.geometry?.dispose?.();
      this.editorAxisConstraintRay.material?.dispose?.();
      this.editorAxisConstraintRay=null;
    }
  },

  updateEditorAxisConstraintRay(){
    // Persistent Shift+X/Y/Z uses the grid guide, not the old temporary axis line.
    const axis=this.editorLockedAxis ? null : this.getEditorHeldAxis();
    const drag=this.editorDrag;
    if(!axis || !drag || (drag.type!=="move" && drag.type!=="startMove")){
      this.removeEditorAxisConstraintRay();
      return;
    }

    let origin=new THREE.Vector3();
    if(drag.type==="startMove"){
      origin.set(this.editorStart.x,this.editorStart.y,this.editorStart.z);
    }else if(this.editorSelectedObjects.length){
      for(const item of drag.startObjects)origin.add(new THREE.Vector3(item.x,item.y,item.z));
      origin.multiplyScalar(1/Math.max(1,drag.startObjects.length));
    }else{
      this.removeEditorAxisConstraintRay();
      return;
    }

    const direction=axis==="x"?new THREE.Vector3(1,0,0):axis==="y"?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);
    const color=axis==="x"?0xff3333:axis==="y"?0x33dd55:0x3388ff;
    const length=100;
    const start=origin.clone().addScaledVector(direction,-length);
    const end=origin.clone().addScaledVector(direction,length);

    if(!this.editorAxisConstraintRay){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(new Array(6),3));
      const material=new THREE.LineBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true,opacity:.95});
      const line=new THREE.Line(geometry,material);
      line.renderOrder=10000;
      this.scene.add(line);
      this.editorAxisConstraintRay=line;
    }else{
      this.editorAxisConstraintRay.material.color.setHex(color);
    }

    const pos=this.editorAxisConstraintRay.geometry.attributes.position;
    pos.setXYZ(0,start.x,start.y,start.z);
    pos.setXYZ(1,end.x,end.y,end.z);
    pos.needsUpdate=true;
  },

  editorAxisConstraintPosition(drag,axis,clientX,clientY){
    if(!this.camera||!this.renderer||!drag)return 0;

    // Do NOT intersect the mouse ray with a world plane here. When the camera
    // looks almost parallel to that plane, tiny mouse changes can produce huge
    // intersection distances, which makes axis dragging jump backwards or fly
    // enormous distances. Instead, project the world axis into screen space and
    // measure the mouse movement along that projected axis.
    const direction=this.editorRotateAxisVector(axis);
    const origin=drag.type==="startMove"
      ? new THREE.Vector3(drag.startStart.x,drag.startStart.y,drag.startStart.z)
      : drag.startObjects.length
        ? drag.startObjects.reduce((v,item)=>v.add(new THREE.Vector3(item.x,item.y,item.z)),new THREE.Vector3()).multiplyScalar(1/drag.startObjects.length)
        : new THREE.Vector3();

    const rect=this.renderer.domElement.getBoundingClientRect();
    const toScreen=(point)=>{
      const p=point.clone().project(this.camera);
      return new THREE.Vector2(
        rect.left+(p.x+1)*.5*rect.width,
        rect.top+(1-p.y)*.5*rect.height
      );
    };

    const center=toScreen(origin);
    const axisPoint=toScreen(origin.clone().add(direction));
    let axisScreen=axisPoint.sub(center);
    let pixelsPerWorld=axisScreen.length();

    // If the axis is almost pointing directly at the camera, its screen
    // projection becomes tiny. Never divide by that tiny number. Use a stable
    // minimum projection instead, preserving direction rather than exploding
    // the movement.
    if(pixelsPerWorld<8){
      const cameraRight=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion).normalize();
      const cameraUp=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion).normalize();
      const rx=Math.abs(direction.dot(cameraRight));
      const uy=Math.abs(direction.dot(cameraUp));
      if(rx>=uy){
        axisScreen.set(direction.dot(cameraRight)>=0?1:-1,0);
      }else{
        axisScreen.set(0,direction.dot(cameraUp)>=0?-1:1);
      }
      pixelsPerWorld=Math.max(8,Math.min(80,this.editorCameraDistance*.9));
    }else{
      axisScreen.divideScalar(pixelsPerWorld);
    }

    const mouseX=clientX-(drag.startX??clientX);
    const mouseY=clientY-(drag.startY??clientY);
    const mouseDelta=new THREE.Vector2(mouseX,mouseY);
    const projectedPixels=mouseDelta.dot(axisScreen);
    const screenScale=Math.max(8,pixelsPerWorld);
    return projectedPixels/screenScale;
  },

  editorAxisConstraintDelta(drag,axis,clientX,clientY){
    return this.editorAxisConstraintPosition(drag,axis,clientX,clientY);
  },

  editorRotateAxisVector(axis){return axis==="x"?new THREE.Vector3(1,0,0):axis==="y"?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);},
  editorRotateHitPoint(axis,clientX,clientY,center){
    const ray=this.editorGetRay(clientX,clientY);if(!ray)return null;
    const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(this.editorRotateAxisVector(axis),center);
    const hit=new THREE.Vector3();return ray.intersectPlane(plane,hit)?hit:null;
  },
  updateEditorRotationHandleAppearance(activeAxis=null){
    const dragging=!!activeAxis;
    for(const h of this.editorSelectionHandles){
      if(!h.userData?.editorRotateHandle)continue;
      const axis=h.userData.axis;
      if(!axis){h.visible=false;continue;}
      h.visible=true;
      h.frustumCulled=false;
      h.renderOrder=10000;
      const active=dragging&&activeAxis===axis;
      h.material.opacity=active?.98:.98;
      h.material.transparent=true;
      const radius=h.userData.radius||1;
      const desiredTube=active?.12:.035;
      const currentTube=h.userData.tube||.035;
      if(Math.abs(currentTube-desiredTube)>.001){
        h.geometry.dispose();
        h.geometry=new THREE.TorusGeometry(radius,desiredTube,8,64);
        h.userData.tube=desiredTube;
      }
    }
  },
  rotateEditorSelectionFromPointer(clientX,clientY){
    const drag=this.editorDrag;if(drag?.type!=="rotate"||!drag.startObjects)return;
    const hit=this.editorRotateHitPoint(drag.axis,clientX,clientY,drag.center);if(!hit)return;
    const v0=drag.startVector.clone().normalize();const v1=hit.clone().sub(drag.center).normalize();
    if(v1.lengthSq()<1e-8)return;
    const axis=this.editorRotateAxisVector(drag.axis);
    let angle=Math.atan2(axis.dot(new THREE.Vector3().crossVectors(v0,v1)),v0.dot(v1));
    if(!this.editorShiftHeld) angle=Math.round(angle/(Math.PI/12))*(Math.PI/12);
    for(const item of drag.startObjects){
      const rel=new THREE.Vector3(item.x-drag.center.x,item.y-drag.center.y,item.z-drag.center.z);
      rel.applyAxisAngle(axis,angle);
      item.o.position.set(drag.center.x+rel.x,drag.center.y+rel.y,drag.center.z+rel.z);

      // Rotate around the editor's WORLD axis, rather than adding to one Euler
      // component. This keeps a blue/Z rotation identical even if the object
      // has previously been rotated around green/Y (or another axis).
      const deltaQuat=new THREE.Quaternion().setFromAxisAngle(axis,angle);
      item.o.quaternion.copy(deltaQuat).multiply(item.startQuaternion);
    }
    this.editorTransformChanged=true;this.updateEditorAllGeometry();this.updateEditorSelectionHelper();this.updateEditorRotationHandleAppearance(drag.axis);this.updateEditorSelectionUI();
  },

  editorHandlePointerDown(e){if(!this.isEditor())return;this.editorPointerX=e.clientX;this.editorPointerY=e.clientY;this.editorShiftHeld=e.shiftKey||this.editorShiftHeld;if(e.button===2){this.editorOrbiting=true;return;}if(e.button===1){this.editorPanning=true;return;}if(e.button!==0||e.target!==this.renderer.domElement)return;
    const rect=this.renderer.domElement.getBoundingClientRect();this.editorPointer.x=((e.clientX-rect.left)/rect.width)*2-1;this.editorPointer.y=-((e.clientY-rect.top)/rect.height)*2+1;this.editorRaycaster.setFromCamera(this.editorPointer,this.camera);
    const handleHits=this.editorRaycaster.intersectObjects(this.editorSelectionHandles,false);
    if(handleHits.length){
      const hit=handleHits[0].object;
      if(this.editorMode==="scale" && hit.userData?.editorResizeHandle){
        this.editorDrag={type:"resize",handle:hit.userData.index,handleMeta:{...hit.userData,startHandlePosition:hit.position.clone()},startX:e.clientX,startY:e.clientY,startBox:this.getEditorSelectionBox()?.clone(),startObjects:this.editorSelectedObjects.map(o=>({o,x:o.position.x,y:o.position.y,z:o.position.z,w:o.userData.w,h:o.userData.h,d:o.userData.d})),startSelected:this.editorStartSelected};
        return;
      }
      if(this.editorMode==="rotate" && hit.userData?.editorRotateHandle){
        const axis=hit.userData.axis;if(!axis)return;
        const box=this.getEditorSelectionBox();if(!box)return;
        const center=box.getCenter(new THREE.Vector3());
        const startHit=this.editorRotateHitPoint(axis,e.clientX,e.clientY,center);
        if(!startHit)return;
        this.editorDrag={type:"rotate",axis,center,startVector:startHit.clone().sub(center),startObjects:this.editorSelectedObjects.map(o=>({o,x:o.position.x,y:o.position.y,z:o.position.z,startQuaternion:o.quaternion.clone()}))};
        this.updateEditorRotationHandleAppearance(axis);
        return;
      }
    }
    if(this.editorMode==="place"){this.editorPlaceAt(e.clientX,e.clientY);return;}
    const hits=this.editorRaycaster.intersectObjects(this.editorObjects,false);
    if(hits.length){const obj=hits[0].object;if(e.shiftKey){this.selectEditorRange(obj);}else if(e.ctrlKey||e.metaKey){this.selectEditorObject(obj,{additive:true});}else if(!this.editorSelectedObjects.includes(obj)){this.selectEditorObject(obj,{additive:false});}else{this.editorSelected=obj;this.editorStartSelected=false;this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorStatus();}this.editorDrag={type:"move",startX:e.clientX,startY:e.clientY,startObjects:this.editorSelectedObjects.map(o=>({o,x:o.position.x,y:o.position.y,z:o.position.z})),startStart:{...this.editorStart},startSelected:this.editorStartSelected};
      const moveAxis=this.getEditorHeldAxis();
      if(moveAxis)this.editorDrag.axisStartAmount=0;
      this.updateEditorAxisConstraintRay();return;}
    const startHits=this.editorRaycaster.intersectObject(this.editorStartMarker,true);if(startHits.length){this.selectEditorStart(e.ctrlKey||e.metaKey);this.editorDrag={type:"startMove",startX:e.clientX,startY:e.clientY,startStart:{...this.editorStart},startSelected:this.editorStartSelected};
    const startAxis=this.getEditorHeldAxis();
    if(startAxis)this.editorDrag.axisStartAmount=0;
    this.updateEditorAxisConstraintRay();return;}
    this.clearEditorSelection();
  },

  editorHandlePointerMove(e){if(!this.isEditor())return;const dx=e.clientX-this.editorPointerX,dy=e.clientY-this.editorPointerY;this.editorPointerX=e.clientX;this.editorPointerY=e.clientY;this.editorShiftHeld=e.shiftKey;
    if(this.editorOrbiting){
      this.editorCameraYaw-=dx*.008;
      this.editorCameraPitch=THREE.MathUtils.clamp(this.editorCameraPitch+dy*.008,-1.52,1.52);
      this.updateEditorCamera(false);
    }else if(this.editorPanning){
      const pan=Math.max(.015,this.editorCameraDistance*.0025);
      const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion).normalize();
      const up=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion).normalize();
      this.camera.position.addScaledVector(right,-dx*pan);
      this.camera.position.addScaledVector(up,dy*pan);
    }
    if(this.editorDrag?.type==="move")this.moveEditorSelectionByPointer(dx,dy);else if(this.editorDrag?.type==="startMove")this.moveEditorStartByPointer(dx,dy);else if(this.editorDrag?.type==="resize")this.resizeEditorSelectionFromHandle(this.editorDrag.handle,e.clientX,e.clientY);else if(this.editorDrag?.type==="rotate")this.rotateEditorSelectionFromPointer(e.clientX,e.clientY);
    if(this.editorMode==="place")this.updateEditorPreviewFromPointer();
  },
  editorHandlePointerUp(e){if(e.button===2)this.editorOrbiting=false;if(e.button===1)this.editorPanning=false;if(e.button===0&&this.editorDrag){if(this.editorTransformChanged)this.editorRecordHistory(this.editorDrag.type==="resize"?"Scale":this.editorDrag.type==="rotate"?"Rotate":"Move");this.editorDrag=null;this.editorTransformChanged=false;this.removeEditorAxisConstraintRay();this.updateEditorRotationHandleAppearance(null);this.updateEditorAxisLockGuide();}},
  editorHandleWheel(e){
    if(!this.isEditor())return;
    e.preventDefault();
    const forward=new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion).normalize();
    const amount=Math.max(.15,this.editorCameraDistance*.04);
    this.camera.position.addScaledVector(forward,-Math.sign(e.deltaY)*amount);
  },

  moveEditorSelectionByPointer(dx,dy){
    const drag=this.editorDrag;if(!drag?.startObjects)return;
    const totalX=this.editorPointerX-drag.startX,totalY=this.editorPointerY-drag.startY;
    const scale=Math.max(.003,this.editorCameraDistance*.0025);
    const right=new THREE.Vector3(Math.cos(this.editorCameraYaw),0,-Math.sin(this.editorCameraYaw));
    const up=new THREE.Vector3(0,1,0);
    const axis=this.getEditorHeldAxis();
    const lockedAxis=this.getEditorMovementLockAxis();

    let delta=right.multiplyScalar(totalX*scale).add(up.multiplyScalar(-totalY*scale));
    if(lockedAxis){
      // Persistent Shift+axis forbids that world axis, but the mouse drag
      // should still follow the user's screen-facing direction. Project the
      // screen drag onto the plane perpendicular to the locked axis, then
      // keep both of the two remaining world axes, allowing diagonal movement.
      const screenRight=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion).normalize();
      const screenUp=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion).normalize();
      delta=screenRight.multiplyScalar(totalX*scale).add(screenUp.multiplyScalar(-totalY*scale));
      delta[lockedAxis]=0;
    }else if(axis){
      const amount=this.editorAxisConstraintDelta(drag,axis,this.editorPointerX,this.editorPointerY);
      const direction=axis==="x"?new THREE.Vector3(1,0,0):axis==="y"?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);
      delta=direction.multiplyScalar(amount);
    }

    // Snap the DRAG DELTA, not the already-transformed position. This keeps
    // the snapped value stable while the pointer moves inside a grid cell,
    // eliminating the old flicker/jitter around snap boundaries.
    if(!this.editorShiftHeld&&this.editorSnapEnabled){
      const step=Math.max(.25,this.editorGridStep);
      delta.x=Math.round(delta.x/step)*step;
      delta.y=Math.round(delta.y/step)*step;
      delta.z=Math.round(delta.z/step)*step;
    }
    for(const item of drag.startObjects){
      item.o.position.set(item.x+delta.x,item.y+delta.y,item.z+delta.z);
    }
    if(drag.startSelected){
      this.editorStart={x:drag.startStart.x+delta.x,y:drag.startStart.y+delta.y,z:drag.startStart.z+delta.z};
      this.updateEditorStartMarker();
    }
    if(this.editorAutoAlign)this.autoAlignSelected();
    this.editorTransformChanged=true;this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorAxisConstraintRay();this.updateEditorAxisLockGuide();
  },

  moveEditorStartByPointer(dx,dy){
    const drag=this.editorDrag;if(!drag?.startStart)return;
    const totalX=this.editorPointerX-drag.startX,totalY=this.editorPointerY-drag.startY;
    const scale=Math.max(.003,this.editorCameraDistance*.0025);
    const right=new THREE.Vector3(Math.cos(this.editorCameraYaw),0,-Math.sin(this.editorCameraYaw));
    const up=new THREE.Vector3(0,1,0);
    const axis=this.getEditorHeldAxis();
    const lockedAxis=this.getEditorMovementLockAxis();

    let d=right.multiplyScalar(totalX*scale).add(up.multiplyScalar(-totalY*scale));
    if(lockedAxis){
      // Use the actual camera screen axes before projecting out the locked
      // world axis, so a vertical screen drag can become horizontal movement
      // when Y is locked (and similarly for the other axes).
      const screenRight=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion).normalize();
      const screenUp=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion).normalize();
      d=screenRight.multiplyScalar(totalX*scale).add(screenUp.multiplyScalar(-totalY*scale));
      d[lockedAxis]=0;
    }else if(axis){
      const amount=this.editorAxisConstraintDelta(drag,axis,this.editorPointerX,this.editorPointerY);
      const direction=axis==="x"?new THREE.Vector3(1,0,0):axis==="y"?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);
      d=direction.multiplyScalar(amount);
    }

    if(!this.editorShiftHeld&&this.editorSnapEnabled){
      const step=Math.max(.25,this.editorGridStep);
      d.x=Math.round(d.x/step)*step;
      d.y=Math.round(d.y/step)*step;
      d.z=Math.round(d.z/step)*step;
    }
    this.editorStart={x:drag.startStart.x+d.x,y:drag.startStart.y+d.y,z:drag.startStart.z+d.z};
    this.updateEditorStartMarker();this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.editorTransformChanged=true;this.updateEditorAxisConstraintRay();
  },

  editorHandleKeydown(e){if(!this.isEditor())return;const active=document.activeElement;if(active&&["INPUT","TEXTAREA","SELECT"].includes(active.tagName))return;const key=e.key.toLowerCase();this.editorShiftHeld=e.shiftKey;
    if(key==="escape"){this.editorMode="select";if(this.editorPlacePanel)this.editorPlacePanel.style.display="none";if(this.editorRightInfo)this.editorRightInfo.style.display="block";this.removeEditorPreview();this.setEditorPalettePreviewVisible(false);this.updateEditorSelectionHelper();this.editorUpdateModeButtons();this.updateEditorStatus();return;}
    if(key==="1"){this.editorMode="select";if(this.editorPlacePanel)this.editorPlacePanel.style.display="none";if(this.editorRightInfo)this.editorRightInfo.style.display="block";this.removeEditorPreview();this.setEditorPalettePreviewVisible(false);this.updateEditorSelectionHelper();this.editorUpdateModeButtons();return;}
    if(key==="2"){this.editorMode="place";if(this.editorPlacePanel)this.editorPlacePanel.style.display="block";if(this.editorRightInfo)this.editorRightInfo.style.display="none";this.ensureEditorPreview();this.setEditorPalettePreviewVisible(true);this.updateEditorSelectionHelper();this.editorUpdateModeButtons();return;}
    if(key==="3"){this.editorMode="scale";if(this.editorPlacePanel)this.editorPlacePanel.style.display="none";if(this.editorRightInfo)this.editorRightInfo.style.display="block";this.removeEditorPreview();this.setEditorPalettePreviewVisible(false);this.updateEditorSelectionHelper();this.editorUpdateModeButtons();this.updateEditorStatus();return;}
    if(key==="4"){this.editorMode="rotate";if(this.editorPlacePanel)this.editorPlacePanel.style.display="none";if(this.editorRightInfo)this.editorRightInfo.style.display="block";this.removeEditorPreview();this.setEditorPalettePreviewVisible(false);this.updateEditorSelectionHelper();this.editorUpdateModeButtons();this.updateEditorStatus();return;}
    if((e.ctrlKey||e.metaKey)&&key==="a"){e.preventDefault();this.editorSelectedObjects=this.editorObjects.slice();this.editorSelected=this.editorSelectedObjects.at(-1)||null;this.editorStartSelected=false;this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorStatus();return;}
    if((e.ctrlKey||e.metaKey)&&key==="z"){e.preventDefault();this.editorUndo();return;}if((e.ctrlKey||e.metaKey)&&key==="y"){e.preventDefault();this.editorRedo();return;}if((e.ctrlKey||e.metaKey)&&key==="d"){e.preventDefault();this.duplicateSelected();return;}
    if(key==="delete"||key==="backspace"){e.preventDefault();this.deleteSelected();return;}
    if(key==="r"){e.preventDefault();if(this.editorMode==="rotate")return;if(e.shiftKey)this.editorHeldTransformKeys.r=true;else this.rotateSelected();return;}
    if(key==="g"&&e.shiftKey){e.preventDefault();this.groupSelected();return;}
    if(key==="g"&&!e.shiftKey){this.editorGridVisible=!this.editorGridVisible;if(this.editorGrid)this.editorGrid.visible=this.editorGridVisible;this.updateEditorStatus();return;}
    if(["x","y","z"].includes(key)){
      if(this.editorMode!=="rotate"){
        if(e.shiftKey){
          e.preventDefault();
          this.toggleEditorAxisLock(key);
        }else{
          this.editorHeldTransformKeys[key]=true;
          this.editorAxis=key;
          this.updateEditorAxisIndicator();
          if(this.editorMode==="scale")this.updateEditorScaleHandleVisibility();
        }
      }else this.updateEditorAxisConstraintRay();
      return;
    }
    if(["arrowleft","arrowright","arrowup","arrowdown","c","v"].includes(key)){
      e.preventDefault();
      if(e.shiftKey||e.ctrlKey||e.metaKey){
        // Shift = slow/free nudge. Ctrl = larger grid nudge.
        if(e.shiftKey){
          this.editorHeldTransformKeys[key]=true;
          this.editorHeldTransformKeys.shift=true;
          this.editorTransformChanged=true;
          this.editorHistoryPending=true;
        }else{
          const amount=5;
          this.nudgeEditorSelection(key,amount);
          if(!e.repeat)this.editorRecordHistory("Nudge");
        }
      }else if(!e.repeat){
        this.nudgeEditorSelection(key,1);
        this.editorRecordHistory("Nudge");
      }
      return;
    }
    if(e.ctrlKey)this.editorHeldTransformKeys.ctrl=true;
    if(["w","a","s","d","q","e"].includes(key)){this.editorHeldTransformKeys[key]=true;return;}
  },
  editorHandleKeyup(e){
    const key=e.key.toLowerCase();
    this.editorShiftHeld=e.shiftKey;
    if(key==="control"||key==="meta")delete this.editorHeldTransformKeys.ctrl;
    if(["x","y","z"].includes(key)){
      delete this.editorHeldTransformKeys[key];
      if(this.editorMode==="scale")this.updateEditorSelectionHelper();
      else if(this.editorDrag?.type==="move"||this.editorDrag?.type==="startMove")this.updateEditorAxisConstraintRay();
      else this.removeEditorAxisConstraintRay();
      this.updateEditorAxisLockGuide();
    }
    if(this.editorHeldTransformKeys[key]){
      delete this.editorHeldTransformKeys[key];
      if(["arrowleft","arrowright","arrowup","arrowdown","c","v"].includes(key)){
        // Slow nudges intentionally keep their decimal position; do not snap/round on release.
        if(this.editorHistoryPending)this.editorRecordHistory("Slow nudge");
        this.editorHistoryPending=false;this.editorTransformChanged=false;
        delete this.editorHeldTransformKeys.shift;
      }
    }
  },

  nudgeEditorSelection(key,amount=1){
    const step=Math.max(.25,this.editorGridStep)*amount;
    const forward=new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion);
    forward.y=0;forward.normalize();
    const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion);
    right.y=0;right.normalize();
    const cardinal=(v)=>{
      if(Math.abs(v.x)>=Math.abs(v.z))return new THREE.Vector3(Math.sign(v.x)||1,0,0);
      return new THREE.Vector3(0,0,Math.sign(v.z)||1);
    };
    const v=new THREE.Vector3();
    if(key==="arrowup")v.copy(cardinal(forward)).multiplyScalar(step);
    if(key==="arrowdown")v.copy(cardinal(forward)).multiplyScalar(-step);
    if(key==="arrowright")v.copy(cardinal(right)).multiplyScalar(step);
    if(key==="arrowleft")v.copy(cardinal(right)).multiplyScalar(-step);
    if(key==="c")v.y=-step;
    if(key==="v")v.y=step;
    const lock=this.getEditorHeldAxis();
    const frozen=this.getEditorMovementLockAxis();
    if(frozen){
      // Persistent Shift+axis restriction: redirect keyboard movement into
      // the plane formed by the other two world axes, just like mouse drag.
      const amount=v.length();
      if(amount>1e-8){
        const allowed=frozen==="x"?["y","z"]:frozen==="y"?["x","z"]:["x","y"];
        const screenDir=v.clone().normalize();
        screenDir[frozen]=0;
        const len=screenDir.length();
        if(len>1e-8)screenDir.multiplyScalar(amount/len);
        else screenDir.set(0,0,0);
        v.copy(screenDir);
      }
      v[frozen]=0;
    }else if(lock){
      if(lock!=="x")v.x=0;if(lock!=="y")v.y=0;if(lock!=="z")v.z=0;
    }
    const snapPosition=(p)=>{
      if(!this.editorSnapEnabled)return p;
      const out=p.clone();
      const grid=Math.max(.25,this.editorGridStep);
      out.x=Math.round(out.x/grid)*grid;out.y=Math.round(out.y/grid)*grid;out.z=Math.round(out.z/grid)*grid;
      return out;
    };
    for(const o of this.editorSelectedObjects)o.position.copy(snapPosition(o.position.clone().add(v)));
    if(this.editorStartSelected){
      const p=snapPosition(new THREE.Vector3(this.editorStart.x,this.editorStart.y,this.editorStart.z).add(v));
      this.editorStart={x:p.x,y:p.y,z:p.z};this.updateEditorStartMarker();
    }
    if(this.editorAutoAlign)this.autoAlignSelected();
    this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.updateEditorAxisLockGuide();this.editorTransformChanged=true;
  },

  updateEditorKeyboardTransform(delta){
    const k=this.editorHeldTransformKeys;
    const keys=["arrowleft","arrowright","arrowup","arrowdown","c","v"];
    if(!keys.some(x=>k[x]))return;
    const speed=1.5; // Shift+direction is the slow/free nudge mode.
    const d=speed*delta;
    const forward=new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion);forward.y=0;forward.normalize();
    const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion);right.y=0;right.normalize();
    const cardinal=(v)=>Math.abs(v.x)>=Math.abs(v.z)?new THREE.Vector3(Math.sign(v.x)||1,0,0):new THREE.Vector3(0,0,Math.sign(v.z)||1);
    const v=new THREE.Vector3();
    if(k.arrowup)v.addScaledVector(cardinal(forward),d);
    if(k.arrowdown)v.addScaledVector(cardinal(forward),-d);
    if(k.arrowright)v.addScaledVector(cardinal(right),d);
    if(k.arrowleft)v.addScaledVector(cardinal(right),-d);
    if(k.c)v.y-=d;
    if(k.v)v.y+=d;
    const lock=this.getEditorHeldAxis();
    const frozen=this.getEditorMovementLockAxis();
    if(frozen){
      // Persistent Shift+axis restriction: redirect keyboard movement into
      // the plane formed by the other two world axes, just like mouse drag.
      const amount=v.length();
      if(amount>1e-8){
        const allowed=frozen==="x"?["y","z"]:frozen==="y"?["x","z"]:["x","y"];
        const screenDir=v.clone().normalize();
        screenDir[frozen]=0;
        const len=screenDir.length();
        if(len>1e-8)screenDir.multiplyScalar(amount/len);
        else screenDir.set(0,0,0);
        v.copy(screenDir);
      }
      v[frozen]=0;
    }else if(lock){
      if(lock!=="x")v.x=0;if(lock!=="y")v.y=0;if(lock!=="z")v.z=0;
    }
    for(const o of this.editorSelectedObjects)o.position.add(v);
    if(this.editorStartSelected){this.editorStart.x+=v.x;this.editorStart.y+=v.y;this.editorStart.z+=v.z;this.updateEditorStartMarker();}
    this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.editorTransformChanged=true;
  },

  snapSelectedToGrid(){const step=Math.max(.25,this.editorGridStep);for(const o of this.editorSelectedObjects){o.position.x=Math.round(o.position.x/step)*step;o.position.y=Math.round(o.position.y/step)*step;o.position.z=Math.round(o.position.z/step)*step;}if(this.editorStartSelected){this.editorStart.x=Math.round(this.editorStart.x/step)*step;this.editorStart.y=Math.round(this.editorStart.y/step)*step;this.editorStart.z=Math.round(this.editorStart.z/step)*step;this.updateEditorStartMarker();}this.updateEditorSelectionHelper();this.updateEditorSelectionUI();},

  autoAlignObjectToNearbyBlocks(obj){
    if(!this.editorAutoAlign||!obj)return false;
    const threshold=Math.max(.08,Math.min(.5,this.editorGridStep*.5));
    const selected=new Set(this.editorSelectedObjects);
    selected.delete(obj);
    let changed=false;
    const box=new THREE.Box3().setFromObject(obj);
    const near=(a0,a1,b0,b1)=>Math.min(a1,b1)-Math.max(a0,b0)>-threshold;
    const endpointsNear=(a0,a1,b0,b1)=>Math.min(Math.abs(a0-b0),Math.abs(a0-b1),Math.abs(a1-b0),Math.abs(a1-b1))<=threshold;
    const rangesTouchOrOverlap=(a0,a1,b0,b1)=>near(a0,a1,b0,b1)||endpointsNear(a0,a1,b0,b1);
    for(const other of this.editorObjects){
      if(other===obj||selected.has(other))continue;
      const b=new THREE.Box3().setFromObject(other);
      const axes=[
        ["x",box.min.x,box.max.x,b.min.x,b.max.x,box.min.y,box.max.y,b.min.y,b.max.y,box.min.z,box.max.z,b.min.z,b.max.z],
        ["y",box.min.y,box.max.y,b.min.y,b.max.y,box.min.x,box.max.x,b.min.x,b.max.x,box.min.z,box.max.z,b.min.z,b.max.z],
        ["z",box.min.z,box.max.z,b.min.z,b.max.z,box.min.x,box.max.x,b.min.x,b.max.x,box.min.y,box.max.y,b.min.y,b.max.y]
      ];
      for(const [axis,amin,amax,bmin,bmax,o10,o11,o20,o21,p10,p11,p20,p21] of axes){
        // A face can align when the other two dimensions overlap OR when
        // their edges/corners are close enough to snap together. This lets
        // blocks form clean toy-train-track style rows, columns, and corners.
        const otherOverlap=rangesTouchOrOverlap(o10,o11,o20,o21)&&rangesTouchOrOverlap(p10,p11,p20,p21);
        if(!otherOverlap)continue;
        const candidates=[bmin-amax,bmax-amin];
        let best=null;
        for(const delta of candidates){
          if(Math.abs(delta)<=threshold&&(!best||Math.abs(delta)<Math.abs(best)))best=delta;
        }
        if(best!==null){
          obj.position[axis]+=best;
          box.min[axis]+=best;box.max[axis]+=best;
          changed=true;

          // Once the touching faces are aligned, also line up nearby
          // corners/edges on the other two axes. This means two equal-size
          // blocks that are almost aligned will snap completely together
          // instead of only having one pair of faces touch.
          const perpendicular=axis==="x"?["y","z"]:axis==="y"?["x","z"]:["x","y"];
          for(const sideAxis of perpendicular){
            const amin2=box.min[sideAxis],amax2=box.max[sideAxis];
            const bmin2=b.min[sideAxis],bmax2=b.max[sideAxis];
            const cornerCandidates=[
              bmin2-amin2,bmax2-amin2,bmin2-amax2,bmax2-amax2
            ];
            let cornerBest=null;
            for(const delta of cornerCandidates){
              if(Math.abs(delta)<=threshold&&(!cornerBest||Math.abs(delta)<Math.abs(cornerBest)))cornerBest=delta;
            }
            if(cornerBest!==null){
              obj.position[sideAxis]+=cornerBest;
              box.min[sideAxis]+=cornerBest;box.max[sideAxis]+=cornerBest;
              changed=true;
            }
          }
        }
      }
    }
    return changed;
  },

  autoAlignSelected(){
    if(!this.editorAutoAlign||!this.editorSelectedObjects.length)return;
    // Align every selected object independently to nearby unselected blocks.
    // This snaps faces flush, rather than merely lining up centers.
    for(const o of this.editorSelectedObjects)this.autoAlignObjectToNearbyBlocks(o);
    this.updateEditorAxisLockGuide();
  },

  groupSelected(){const objs=this.editorSelectedObjects.filter(Boolean);if(objs.length<2)return;const id=this.editorNextGroupId++;for(const o of objs)o.userData.groupId=id;this.editorGroups[id]=objs.map(o=>o.uuid);this.editorSetStatus(`Grouped ${objs.length} blocks. Shift+G again creates a new group.`);this.editorRecordHistory("Group blocks");this.updateEditorSelectionUI();},

  setSelectedEditorRole(role){const objs=this.editorSelectedObjects;if(!objs.length)return;for(const o of objs){o.userData.type=role;this.updateEditorRoleVisual(o);}this.updateEditorAllGeometry();this.updateEditorSelectionUI();this.editorRecordHistory(`Set role: ${role}`);},

  editorDirectionalScaleChanged(key,value){const obj=this.editorSelectedObjects.length===1?this.editorSelectedObjects[0]:null;if(!obj||!Number.isFinite(value))return;const old=Number(this.editorDirectionalScaleValues[key]||0);const delta=value-old;if(Math.abs(delta)<1e-9)return;this.editorDirectionalScaleValues[key]=value;const axis=key[0],sign=key[1]==="+"?1:-1;const sizeKey=axis==="x"?"w":axis==="y"?"h":"d";const minSize=.25;const oldSize=Math.max(minSize,obj.userData[sizeKey]||1);const newSize=Math.max(minSize,oldSize+delta);const actual=newSize-oldSize;obj.userData[sizeKey]=newSize;obj.position[axis]+=sign*actual/2;this.updateEditorAllGeometry();this.updateEditorSelectionHelper();this.updateEditorSelectionUI();this.editorRecordHistory("Directional scale");},

  updateEditorCamera(force=false){
    if(!this.camera||!this.isEditor())return;
    this.camera.fov=this.editorCameraFov;
    this.camera.aspect=window.innerWidth/window.innerHeight;
    this.camera.updateProjectionMatrix();
    // The editor camera is a free camera now: its own position and rotation
    // change directly. It never orbits or pivots around an invisible target.
    this.camera.rotation.order="YXZ";
    this.camera.rotation.y=this.editorCameraYaw;
    this.camera.rotation.x=-this.editorCameraPitch;
    this.camera.rotation.z=0;
  },

  editorSerializeState(){return JSON.stringify(this.getEditorLevelData());},
  editorRestoreState(json){const data=JSON.parse(json);for(const o of this.editorObjects.slice())this.removeEditorObject(o);this.editorObjects=[];this.editorLevelName=data.name||"Untitled Level";this.editorStart={...(data.start||{x:0,y:2,z:0})};for(const d of data.platforms||[])this.makeEditorMesh(d);this.updateEditorStartMarker();this.clearEditorSelection();this.updateEditorStatus();},
  editorResetHistory(){this.editorHistory=[];this.editorHistoryIndex=-1;this.editorHistoryApplying=false;},
  editorRecordHistory(label){if(this.editorHistoryApplying)return;const state=this.editorSerializeState();if(this.editorHistory[this.editorHistoryIndex]?.state===state)return;this.editorHistory=this.editorHistory.slice(0,this.editorHistoryIndex+1);this.editorHistory.push({label,state});if(this.editorHistory.length>80)this.editorHistory.shift();this.editorHistoryIndex=this.editorHistory.length-1;},
  editorUndo(){if(this.editorHistoryIndex<=0)return;this.editorHistoryIndex--;this.editorHistoryApplying=true;this.editorRestoreState(this.editorHistory[this.editorHistoryIndex].state);this.editorHistoryApplying=false;this.editorSetStatus("Undo: "+this.editorHistory[this.editorHistoryIndex+1]?.label);},
  editorRedo(){if(this.editorHistoryIndex>=this.editorHistory.length-1)return;this.editorHistoryIndex++;this.editorHistoryApplying=true;this.editorRestoreState(this.editorHistory[this.editorHistoryIndex].state);this.editorHistoryApplying=false;this.editorSetStatus("Redo: "+this.editorHistory[this.editorHistoryIndex]?.label);},

  toggleEditorKeybinds(){if(this.editorKeybindModal){this.editorKeybindModal.remove();this.editorKeybindModal=null;return;}const m=document.createElement("div");Object.assign(m.style,{position:"fixed",inset:"0",zIndex:"2000",background:"rgba(0,0,0,.7)",display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"auto"});const card=document.createElement("div");Object.assign(card.style,{width:"min(620px,90vw)",maxHeight:"80vh",overflowY:"auto",background:"#151515",color:"white",padding:"20px",borderRadius:"12px",boxShadow:"0 12px 50px rgba(0,0,0,.5)"});card.innerHTML=`<h2 style="margin-top:0">Editor Keybinds</h2><b>Modes</b><br>1 Select • 2 Place • 3 Scale • 4 Rotate • Escape Select<br><br><b>Selection</b><br>Ctrl-click toggle • Shift-click range • Ctrl+A select all • Shift+G group • Delete remove<br><br><b>Movement</b><br>Arrow keys nudge relative to camera • Shift = farther nudge • Ctrl = smooth movement • C/V vertical • X/Y/Z = temporary axis • Shift+X/Y/Z = freeze that movement axis (press again to unlock)<br><br><b>Camera</b><br>W/A/S/D move • Q/E vertical • RMB camera look • MMB pan • Wheel zoom<br><br><b>Rotation</b><br>Rotate mode: drag X/Y/Z rings • 15° steps • Shift = smooth • R = 90°<br><br><b>History</b><br>Ctrl+Z undo • Ctrl+Y redo<br><br><b>Snapping</b><br>Shift temporarily disables snapping while dragging • Auto-align snaps nearby block faces flush with no gap.`;const close= document.createElement("button");close.textContent="Close";close.style.cssText="margin-top:14px;padding:8px 14px";close.onclick=()=>this.toggleEditorKeybinds();card.appendChild(close);m.appendChild(card);document.body.appendChild(m);this.editorKeybindModal=m;},

  updateEditor(delta){
    if(!this.isEditor())return;
    const k=this.editorHeldTransformKeys;
    const camSpeed=this.editorShiftHeld?24:(k.ctrl?3.5:10);
    const forward=new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion).normalize();
    const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion).normalize();
    if(k.w)this.camera.position.addScaledVector(forward,camSpeed*delta);
    if(k.s)this.camera.position.addScaledVector(forward,-camSpeed*delta);
    if(k.a)this.camera.position.addScaledVector(right,-camSpeed*delta);
    if(k.d)this.camera.position.addScaledVector(right,camSpeed*delta);
    if(k.q)this.camera.position.y-=camSpeed*delta;
    if(k.e)this.camera.position.y+=camSpeed*delta;
    this.updateEditorKeyboardTransform(delta);
    if(k.r&&k.shift){for(const o of this.editorSelectedObjects)o.rotation[this.editorAxis]+=delta*2.8;this.updateEditorSelectionHelper();this.updateEditorSelectionUI();}
    this.updateEditorCamera(false);
    if(this.editorMode==="place")this.updateEditorPreviewFromPointer();
    if(this.editorSelectionFrame&&this.editorSelectedObjects.length)this.updateEditorSelectionHelper();
    if(this.editorStartMarker)this.updateEditorStartMarker();
    this.updateEditorAxisLockGuide();
  },

  setupMenu() {
    const mainMenu = document.getElementById("mainMenu");
    const pauseMenu = document.getElementById("pauseMenu");
    const settingsMenu = document.getElementById("settingsMenu");
    const levelEditorMenu = document.getElementById("levelEditorMenu");
    const victoryMenu = document.getElementById("victoryMenu");

    const playCampaignBtn = document.getElementById("playCampaignBtn");
    const openLevelEditorBtn = document.getElementById("openLevelEditorButton");
    const openSettingsBtn = document.getElementById("openSettingsButton");

    const resumeBtn = document.getElementById("resumeButton");
    const restartBtn = document.getElementById("restartButton");
    const openSettingsFromPauseBtn = document.getElementById("openSettingsFromPauseButton");
    const mainMenuFromPauseBtn = document.getElementById("mainMenuFromPauseBtn");
    const victoryMainMenuBtn = document.getElementById("victoryMainMenuBtn");

    const closeSettingsBtn = document.getElementById("closeSettingsButton") || document.getElementById("backFromSettingsButton");
    const backFromEditorBtn = document.getElementById("backFromEditorButton");

    const safeAdd = (element, type, handler) => {
      if (element) element.addEventListener(type, handler);
    };

    const openSettings = (fromMenu) => {
      this.previousMenu = fromMenu;
      if (fromMenu) {
        fromMenu.classList.add("hidden");
        fromMenu.classList.remove("visible");
      }
      if (settingsMenu) {
        settingsMenu.classList.remove("hidden");
        settingsMenu.classList.add("visible");
      }
    };

    const closeSettings = () => {
      this.applySettings();
      this.syncPauseMenu();

      if (settingsMenu) {
        settingsMenu.classList.add("hidden");
        settingsMenu.classList.remove("visible");
      }
      
      const targetMenu = this.previousMenu || mainMenu;
      if (targetMenu) {
        targetMenu.classList.remove("hidden");
        targetMenu.classList.add("visible");
      }
    };

    safeAdd(playCampaignBtn, "click", () => {
      if (mainMenu) {
        mainMenu.classList.add("hidden");
        mainMenu.classList.remove("visible");
      }
      this.loadCampaignLevel(0);
      this.startGame();
    });

    safeAdd(openLevelEditorBtn, "click", () => {
      if (mainMenu) {
        mainMenu.classList.add("hidden");
        mainMenu.classList.remove("visible");
      }
      if (levelEditorMenu) {
        levelEditorMenu.classList.remove("hidden");
        levelEditorMenu.classList.add("visible");
      }
    });

    safeAdd(openSettingsBtn, "click", () => {
      openSettings(mainMenu);
    });

    safeAdd(resumeBtn, "click", () => {
      this.resumeGame();
    });

    safeAdd(restartBtn, "click", () => {
      this.restartLevel();
    });

    safeAdd(openSettingsFromPauseBtn, "click", () => {
      openSettings(pauseMenu);
    });

    safeAdd(mainMenuFromPauseBtn, "click", () => {
      this.returnToMainMenu();
    });

    safeAdd(victoryMainMenuBtn, "click", () => {
      if (victoryMenu) {
        victoryMenu.classList.add("hidden");
        victoryMenu.classList.remove("visible");
      }
      this.returnToMainMenu();
    });

    safeAdd(closeSettingsBtn, "click", () => {
      closeSettings();
    });

    safeAdd(backFromEditorBtn, "click", () => {
      if (this.isEditor()) {
        this.exitLevelEditor();
        return;
      }
      if (levelEditorMenu) {
        levelEditorMenu.classList.add("hidden");
        levelEditorMenu.classList.remove("visible");
      }
      if (mainMenu) {
        mainMenu.classList.remove("hidden");
        mainMenu.classList.add("visible");
      }
    });

    const createNewLevelBtn = document.getElementById("createNewLevelBtn");
    const levelDataTextarea = document.getElementById("levelDataTextarea");
    const editorStatus = document.getElementById("editorStatus");
    const importFileInput = document.getElementById("importFileInput");
    const uploadFileBtn = document.getElementById("uploadFileBtn");
    const playLevelBtn = document.getElementById("playLevelBtn");
    const copyToClipboardBtn = document.getElementById("copyToClipboardBtn");

    safeAdd(createNewLevelBtn, "click", () => {
      if (editorStatus) editorStatus.textContent = "";
      this.enterLevelEditor({ newLevel: true });
    });

    safeAdd(copyToClipboardBtn, "click", () => {
      let data = levelDataTextarea ? levelDataTextarea.value.trim() : "";
      if (!data) {
        data = this.getExportData();
        if (levelDataTextarea) levelDataTextarea.value = data;
      }
      navigator.clipboard.writeText(data).catch((err) => {
        console.error("Failed to copy to clipboard:", err);
      });
    });

    safeAdd(playLevelBtn, "click", () => {
      const rawData = levelDataTextarea ? levelDataTextarea.value.trim() : "";

      const success = this.loadLevelFromData(rawData);
      if (success) {
        if (editorStatus) editorStatus.textContent = "";

        if (levelEditorMenu) {
          levelEditorMenu.classList.add("hidden");
          levelEditorMenu.classList.remove("visible");
        }

        this.startGame();
      }
    });

    safeAdd(uploadFileBtn, "click", () => {
      if (importFileInput) importFileInput.click();
    });

    safeAdd(importFileInput, "change", (e) => {
      if (editorStatus) editorStatus.textContent = "";
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target.result;
        if (levelDataTextarea) {
          levelDataTextarea.value = content;
        }
        if (this.isEditor()) {
          try {
            this.loadEditorData(JSON.parse(content));
          } catch (err) {
            this.editorSetStatus("Import failed: " + err.message);
          }
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    if (levelDataTextarea) {
      levelDataTextarea.addEventListener("input", () => {
        if (editorStatus) editorStatus.textContent = "";
      });
    }
  },

  // ==============================
  // CONTROLS
  // ==============================
  setupControls() {
    const sensitivitySlider = document.getElementById("sensitivitySlider");
    const sensitivityValue = document.getElementById("sensitivityValue");

    if (sensitivitySlider) {
      this.mouseSensitivity = parseFloat(sensitivitySlider.value);
      if (sensitivityValue) {
        sensitivityValue.textContent = this.mouseSensitivity.toFixed(3);
      }

      sensitivitySlider.addEventListener("input", () => {
        const value = parseFloat(sensitivitySlider.value);
        if (sensitivityValue) {
          sensitivityValue.textContent = value.toFixed(3);
        }
        this.mouseSensitivity = value;
      });
    }

    const toggleSprintCheckbox = document.getElementById("toggleSprint");
    const pauseToggleSprintCheckbox = document.getElementById("pauseToggleSprint");

    const updateToggleSprint = (enabled) => {
      this.toggleSprintEnabled = enabled;

      if (toggleSprintCheckbox && toggleSprintCheckbox.checked !== enabled) {
        toggleSprintCheckbox.checked = enabled;
      }
      if (pauseToggleSprintCheckbox && pauseToggleSprintCheckbox.checked !== enabled) {
        pauseToggleSprintCheckbox.checked = enabled;
      }

      if (!this.toggleSprintEnabled) {
        const shiftHeld = !!(this.keys["shift"] || this.keys["shiftleft"] || this.keys["shiftright"]);
        this.isSprinting = shiftHeld;
      }
    };

    if (toggleSprintCheckbox) {
      this.toggleSprintEnabled = toggleSprintCheckbox.checked;
      toggleSprintCheckbox.addEventListener("change", (e) => {
        updateToggleSprint(e.target.checked);
      });
    }

    if (pauseToggleSprintCheckbox) {
      pauseToggleSprintCheckbox.addEventListener("change", (e) => {
        updateToggleSprint(e.target.checked);
      });
    }

    const invertXCheckbox = document.getElementById("invertX");
    if (invertXCheckbox) {
      this.invertX = invertXCheckbox.checked;
      invertXCheckbox.addEventListener("change", (e) => {
        this.invertX = e.target.checked;
      });
    }

    const invertYCheckbox = document.getElementById("invertY");
    if (invertYCheckbox) {
      this.invertY = invertYCheckbox.checked;
      invertYCheckbox.addEventListener("change", (e) => {
        this.invertY = e.target.checked;
      });
    }

    window.addEventListener("keydown", (e) => {
      const key = e.key.toLowerCase();

      if (this.isEditor()) {
        this.editorHandleKeydown(e);
        return;
      }

      if (e.ctrlKey && key === "w") {
        e.preventDefault();
      }

      if (this.isMenu()) {
        if (key === "enter") {
          this.startGame();
        }
        return;
      }

      if (key === "p" && !e.repeat) {
        if (this.isPlaying()) {
          this.pauseGame();
          return;
        }

        if (this.isPaused()) {
          this.resumeGame();
          return;
        }
      }

      if (!this.isPlaying()) return;

      this.keys[key] = true;
      if (e.code) this.keys[e.code.toLowerCase()] = true;

      if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.key === "Shift") {
        this.keys["shift"] = true;
        if (e.code === "ShiftLeft") this.keys["shiftleft"] = true;
        if (e.code === "ShiftRight") this.keys["shiftright"] = true;

        if (this.toggleSprintEnabled && !e.repeat) {
          this.isSprinting = !this.isSprinting;
        }
      }

      if (key === "r") {
        if (this.lastCheckpoint) {
          this.player.position.copy(this.lastCheckpoint);
        } else {
          this.player.position.set(0, 5, 0);
        }

        this.velocity.set(0, 0, 0);
        this.moveVelocity.set(0, 0, 0);

        this.isWallRunning = false;
        this.isWallSliding = false;
        this.isWallClinging = false;

        this.wallRunTimer = 0;
        this.wallJumpLockTimer = 0;
        this.wallJumpCooldown = 0;
        this.wallJumpStaminaTimer = 0;
        this.isTouchingWall = false;

        this.wallJumpDrainTarget = this.maxStamina;
        this.respawnRefill = true;
      }

      if (e.code === "Space") {
        this.jumpHeld = true;
        this.jumpBufferTimer = this.jumpBufferTime;
      }
    });

    window.addEventListener("keyup", (e) => {
      if (this.isEditor()) { this.editorHandleKeyup(e); return; }
      const key = e.key.toLowerCase();

      this.keys[key] = false;
      if (e.code) this.keys[e.code.toLowerCase()] = false;

      if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.key === "Shift") {
        this.keys["shift"] = false;
        this.keys["shiftleft"] = false;
        this.keys["shiftright"] = false;

        if (!this.toggleSprintEnabled) {
          this.isSprinting = false;
        }
      }

      if (!this.isPlaying()) return;

      if (e.code === "Space") {
        this.jumpHeld = false;
      }
    });

    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

    this.renderer.domElement.addEventListener("pointerdown", (e) => {
      if (this.isEditor()) this.editorHandlePointerDown(e);
    });
    this.renderer.domElement.addEventListener("pointermove", (e) => {
      if (this.isEditor()) this.editorHandlePointerMove(e);
    });
    this.renderer.domElement.addEventListener("pointerup", (e) => {
      if (this.isEditor()) this.editorHandlePointerUp(e);
    });
    this.renderer.domElement.addEventListener("wheel", (e) => {
      if (this.isEditor()) this.editorHandleWheel(e);
    }, { passive: false });

    document.body.addEventListener("click", () => {
      if (!this.isPlaying()) return;
      document.body.requestPointerLock();
    });

    window.addEventListener("mousemove", (e) => {
      if (
        this.isPlaying() &&
        document.pointerLockElement !== null
      ) {
        const invertX = this.invertX ? -1 : 1;
        const invertY = this.invertY ? -1 : 1;

        this.cameraRotation -= e.movementX * this.mouseSensitivity * invertX;
        this.cameraPitch += e.movementY * this.mouseSensitivity * invertY;

        this.cameraPitch = Math.max(-1.2, Math.min(1.2, this.cameraPitch));
      }
    });

    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  },

  // ==============================
  // MOVEMENT
  // ==============================
  updateMovement(delta) {
    if (!this.toggleSprintEnabled) {
      this.isSprinting = !!(this.keys["shift"] || this.keys["shiftleft"] || this.keys["shiftright"]);
    }

    const grounded = this.canJump;

    if (grounded) {
      const regenSpeed = 1.3;
      const t = this.stamina / this.maxStamina;
      const regenFactor = 1 - (t * t);

      this.stamina += regenFactor * regenSpeed * this.maxStamina * delta;
    }

    const wallJumpStaminaActive = this.wallJumpStaminaTimer > 0;

    // A walljump and wall-cling/run/slide are mutually exclusive stamina states.
    // This prevents the wall-cling drain and wall-jump drain from stacking.
    if (wallJumpStaminaActive) {
      this.stamina -= this.wallJumpDrainRate * delta;
      this.wallJumpStaminaTimer = Math.max(
        0,
        this.wallJumpStaminaTimer - delta
      );
    }
    else if (this.isWallRunning) {
      this.stamina -= this.wallRunDrain * delta;
      this.wallRunTimer -= delta;
    }
    else if (this.isWallClinging) {
      this.stamina -= this.wallClingDrain * delta;
    }
    else if (this.isWallSliding) {
      this.stamina -= this.wallSlideDrain * delta;
    }

    this.stamina = THREE.MathUtils.clamp(
      this.stamina,
      0,
      this.maxStamina
    );

    const noStamina = this.stamina <= 0.01;

    if (noStamina) {
      this.stamina = 0;
      // Keep the sprint input/toggle active. Sprint speed simply becomes unavailable
      // until stamina starts recovering.
      this.isWallRunning = false;
      this.isWallClinging = false;
      this.isWallSliding = false;
    }

    if (
      this.isWallRunning &&
      (
        this.wallRunTimer <= 0 ||
        this.canJump ||
        !this.isSprinting ||
        noStamina
      )
    ) {
      this.isWallRunning = false;
    }

    const forward = new THREE.Vector3(
      Math.sin(this.cameraRotation),
      0,
      Math.cos(this.cameraRotation)
    );

    const right = new THREE.Vector3(
      forward.z,
      0,
      -forward.x
    );

    const inputLocked = this.wallJumpLockTimer > 0;

    this.moveDirection.set(0, 0, 0);

    if (!inputLocked) {
      if (this.keys["w"]) this.moveDirection.add(forward);
      if (this.keys["s"]) this.moveDirection.sub(forward);
      if (this.keys["d"]) this.moveDirection.sub(right);
      if (this.keys["a"]) this.moveDirection.add(right);
    }

    if (this.moveDirection.lengthSq() > 0) {
      this.moveDirection.normalize();
    }

    let targetSpeed = this.maxSpeed;

    if (this.isSprinting && this.stamina > 0.01) {
      targetSpeed *= this.sprintMultiplier;
    }

    if (this.isWallRunning) {
      targetSpeed = this.wallRunSpeed;
    }

    const targetVelocity =
      this.moveDirection.clone().multiplyScalar(targetSpeed);

    const accel =
      this.canJump ? this.acceleration : this.airAcceleration;

    const t2 = 1 - Math.exp(-accel * delta);

    if (!inputLocked) {
      this.moveVelocity.lerp(targetVelocity, t2);
    }

    if (this.moveDirection.lengthSq() === 0) {
      const frictionAmount =
        this.canJump ? this.friction : this.airFriction;

      this.moveVelocity.multiplyScalar(
        Math.max(0, 1 - frictionAmount * delta)
      );
    }

    this.player.position.x += this.moveVelocity.x * delta;
    this.player.position.z += this.moveVelocity.z * delta;

    let foundWall = false;
    let shouldCling = false;
    let shouldSlide = false;

    this.isTouchingWall = false;

    if (!this.canJump && !noStamina && this.wallJumpMovementLockTimer <= 0 && !wallJumpStaminaActive) {
      const wallDistance = this.playerRadius + 0.05;

      const checks = [
        { dir: new THREE.Vector3(1,0,0), normal: new THREE.Vector3(-1,0,0) },
        { dir: new THREE.Vector3(-1,0,0), normal: new THREE.Vector3(1,0,0) },
        { dir: new THREE.Vector3(0,0,1), normal: new THREE.Vector3(0,0,-1) },
        { dir: new THREE.Vector3(0,0,-1), normal: new THREE.Vector3(0,0,1) }
      ];

      for (const check of checks) {
        const raycaster = new THREE.Raycaster(
          this.player.position,
          check.dir,
          0,
          wallDistance
        );

        const hits = raycaster.intersectObjects(this.colliders);

        if (hits.length === 0) continue;

        foundWall = true;
        this.isTouchingWall = true;

        this.wallNormal.copy(check.normal);

        const wallDot =
          this.moveDirection.dot(check.normal.clone().negate());

        const holdingTowardWall = wallDot > 0.5;
        const sprinting = this.isSprinting;

        // During the smooth wall-jump stamina drain, do not also activate
        // wall-running/clinging/sliding stamina drain.
        if (wallJumpStaminaActive) {
          break;
        }

        if (
          sprinting &&
          holdingTowardWall &&
          this.moveDirection.lengthSq() > 0 &&
          this.stamina > 0
        ) {
          if (!this.isWallRunning) {
            this.isWallRunning = true;
            this.wallRunTimer = this.wallRunDuration;
          }

          this.velocity.y = Math.max(
            this.velocity.y,
            this.wallRunUpSpeed
          );
        }
        else if (
          holdingTowardWall &&
          !this.isWallRunning &&
          this.stamina > 0
        ) {
          shouldCling = true;

          if (this.velocity.y < -this.wallClingSpeed) {
            this.velocity.y = -this.wallClingSpeed;
          }
        }
        else if (
          !this.isWallRunning &&
          this.stamina > 0
        ) {
          shouldSlide = true;

          if (this.velocity.y < -this.wallSlideSpeed) {
            this.velocity.y = -this.wallSlideSpeed;
          }
        }

        break;
      }
    }

    this.isWallClinging = shouldCling;
    this.isWallSliding = shouldSlide;

    if (!foundWall) {
      this.isWallRunning = false;
      this.isTouchingWall = false;
    }

    if (this.canJump) {
      this.isWallRunning = false;
      this.isWallSliding = false;
      this.isWallClinging = false;
    }
  },
  
  checkGoalTrigger() {
    if (this.levelCompleting || this.isVictory) return;
    const playerBox = new THREE.Box3().setFromObject(this.player);
    const unlocked = this.checkpointsCollected >= this.totalCheckpoints;

    for (const goalTrigger of (this.goalTriggers || [])) {
      if (!goalTrigger) continue;
      const fill = goalTrigger.children?.[0];
      // A locked goal stays gray; once every checkpoint is collected it turns red.
      if (unlocked) {
        fill?.material?.color?.set(0xff3333);
        fill?.material?.emissive?.set?.(0x771111);
      } else {
        fill?.material?.color?.set(0x777777);
        fill?.material?.emissive?.set?.(0x222222);
      }
      if (unlocked && playerBox.intersectsBox(new THREE.Box3().setFromObject(fill || goalTrigger))) {
        // Goals are instantaneous. Checkpoints keep their collection animation.
        this.levelCompleting = true;
        this.completeLevel();
        return;
      }
    }

    if (this.levelStartTriggerGrace > 0) {
      // Checkpoints overlapping the spawn are deliberately not armed yet.
      // The player must leave the gate and enter it again.
      for (const trigger of (this.checkpointTriggers||[])) {
        if (!trigger) continue;
        const fill=trigger.children?.[0]||trigger;
        const box=new THREE.Box3().setFromObject(fill);
        if (!playerBox.intersectsBox(box)) trigger.userData.armed=true;
      }
      return;
    }

    for (let i=0;i<(this.checkpointTriggers||[]).length;i++) {
      const trigger=this.checkpointTriggers[i];
      if(!trigger||trigger.userData?.collected)continue;
      const fill=trigger.children?.[0]||trigger;
      const box=new THREE.Box3().setFromObject(fill); box.expandByScalar(-.05);
      const inside=playerBox.intersectsBox(box);
      if(!inside){trigger.userData.armed=true;continue;}
      if(!trigger.userData.armed)continue;
      trigger.userData.collected=true;
      this.checkpointsCollected++;
      this.lastCheckpoint=trigger.position.clone();
      this.lastCheckpoint.y+=2;
      this.checkpointAnimating=true;
      this.animateTriggerGateDisappear(trigger,.25);
      setTimeout(()=>{
        if(trigger.parent)trigger.parent.remove(trigger);
        this.checkpointTriggers[i]=null;
        this.checkpointAnimating=false;
      },300);
      break;
    }
  },

  updateGoalCounter() {
    if (!this.goalCounterMesh || !this.goalCounterCtx) return;

    const ctx = this.goalCounterCtx;
    const canvas = this.goalCounterCanvas;
    const sprite = this.goalCounterMesh;

    const distance = this.player.position.distanceTo(sprite.position);

    let resolution = 256;
    if (distance < 40) resolution = 512;
    if (distance < 20) resolution = 1024;

    if (canvas.width !== resolution) {
      canvas.width = resolution;
      canvas.height = resolution / 2;
      sprite.material.map.needsUpdate = true;
    }

    const visible = distance < 120;
    sprite.visible = visible;

    const scale = Math.max(2, 8 - distance * 0.05);
    sprite.scale.set(scale * 2, scale, 1);

    if (!visible) return;

    sprite.lookAt(this.camera.position);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const unlocked = this.checkpointsCollected >= this.totalCheckpoints;
    ctx.fillStyle = unlocked ? "#ff4444" : "#aaaaaa";

    ctx.font = `bold ${canvas.height * 0.45}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
      `${this.checkpointsCollected}/${this.totalCheckpoints}`,
      canvas.width / 2,
      canvas.height / 2
    );

    sprite.material.map.needsUpdate = true;
  },

  createTriggerMaterial(baseColor) {
    return new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: baseColor,
      transparent: true,
      opacity: 0.9
    });
  },

  animateTriggerGateDisappear(trigger, duration = 0.25) {
    if(!trigger)return;
    const parts=trigger.children.filter(o=>o.isMesh||o.isLineSegments);
    const start=parts.map(mesh=>({mesh,scale:mesh.scale.clone(),y:mesh.position.y,height:mesh.geometry?.parameters?.height||3.5}));
    const startTime=performance.now();
    const animate=(time)=>{
      const t=Math.min((time-startTime)/1000/duration,1);
      const ease=1-Math.pow(1-t,3);
      for(const item of start){
        const m=item.mesh;
        m.scale.x=THREE.MathUtils.lerp(item.scale.x,0,ease);
        m.scale.z=THREE.MathUtils.lerp(item.scale.z,0,ease);
        m.scale.y=THREE.MathUtils.lerp(item.scale.y,.05,ease);
        const currentHeight=item.height*m.scale.y;
        m.position.y=item.y-(item.height-currentHeight)/2;
        if(m.material){m.material.transparent=true;m.material.opacity=THREE.MathUtils.lerp(m.material.opacity,0,ease);}
      }
      const label=trigger.userData?.label;
      if(label?.material){label.material.transparent=true;label.material.opacity=1-ease;}
      if(t<1)requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  },

  animateShrinkToFloor(mesh, duration = 0.25) {
    const startTime = performance.now();
    const startScale = mesh.scale.clone();
    const startY = mesh.position.y;
    const originalHeight = mesh.geometry.parameters.height;

    const animate = (time) => {
      const elapsed = (time - startTime) / 1000;
      const t = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);

      mesh.scale.x = THREE.MathUtils.lerp(startScale.x, 0, ease);
      mesh.scale.z = THREE.MathUtils.lerp(startScale.z, 0, ease);
      mesh.scale.y = THREE.MathUtils.lerp(startScale.y, 0.05, ease);

      const currentHeight = originalHeight * mesh.scale.y;

      mesh.position.y = startY - (originalHeight - currentHeight) / 2;

      if (t < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  },
  
  // ==============================
  // GRAVITY & JUMPING
  // ==============================
  updateGravity(delta) {
    let gravityForce = this.gravity;

    if (this.jumpHeld && this.velocity.y > 0) {
      gravityForce *= 0.45;
    }

    if (this.velocity.y < 0) {
      gravityForce *= 1.4;
    }

    this.velocity.y -= gravityForce * delta;

    if (this.canJump) {
      this.coyoteTimer = this.coyoteTime;
    } else {
      this.coyoteTimer -= delta;
    }

    this.jumpBufferTimer -= delta;

    const touchingWall =
      this.isWallSliding ||
      this.isWallClinging ||
      this.isWallRunning;

    const canGroundJump =
      this.jumpBufferTimer > 0 &&
      this.coyoteTimer > 0 &&
      !touchingWall;

    const canWallJump =
      this.jumpBufferTimer > 0 &&
      this.isTouchingWall &&
      !this.canJump &&
      this.wallJumpCooldown <= 0 &&
      this.stamina >= this.staminaCostJump;

    if (canGroundJump) {
      this.velocity.y = this.jumpStrength;

      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      this.canJump = false;
      this.isWallSliding = false;
      this.isWallClinging = false;
      this.isWallRunning = false;
    } else if (canWallJump) {
      // Jump upward and directly away from the wall.
      this.velocity.y = this.wallJumpForce || this.jumpStrength;

      this.moveVelocity.x =
        this.wallNormal.x * this.wallJumpSideForce;

      this.moveVelocity.z =
        this.wallNormal.z * this.wallJumpSideForce;

      // Push slightly away from the wall so collision resolution
      // does not immediately cancel the wall-jump momentum.
      this.player.position.x +=
        this.wallNormal.x * this.wallJumpPushOut;

      this.player.position.z +=
        this.wallNormal.z * this.wallJumpPushOut;

      // Start the smooth wall-jump stamina drain.
      // Defaults remove 20 stamina over 0.5 seconds.
      this.wallJumpStaminaTimer = this.wallJumpStaminaDuration;

      // Prevent an immediate re-grab of the same wall.
      this.wallJumpCooldown = this.wallJumpCooldownTime;
      this.wallJumpLockTimer = 0.25;
      this.wallJumpMovementLockTimer = 0.12;

      this.jumpBufferTimer = 0;
      this.isTouchingWall = false;
      this.isWallSliding = false;
      this.isWallClinging = false;
      this.isWallRunning = false;
    }

    this.player.position.y += this.velocity.y * delta;
  },

  // ==============================
  // COLLISIONS
  // ==============================
  checkCollisions() {
    this.canJump = false;

    const pos = this.player.position;

    const playerBox = new THREE.Box3(
      new THREE.Vector3(pos.x - this.playerWidth, pos.y - this.playerRadius, pos.z - this.playerWidth),
      new THREE.Vector3(pos.x + this.playerWidth, pos.y + this.playerRadius, pos.z + this.playerWidth)
    );

    const predictedPos = pos.clone().add(
      this.moveVelocity.clone().multiplyScalar(this.delta)
    );

    const predictedBox = new THREE.Box3(
      new THREE.Vector3(predictedPos.x - this.playerWidth, predictedPos.y - this.playerRadius, predictedPos.z - this.playerWidth),
      new THREE.Vector3(predictedPos.x + this.playerWidth, predictedPos.y + this.playerRadius, predictedPos.z + this.playerWidth)
    );

    let grounded = false;

    for (const collider of this.colliders) {
      const box = new THREE.Box3().setFromObject(collider);

      if (!playerBox.intersectsBox(box) && !predictedBox.intersectsBox(box)) continue;

      const overlapX = Math.min(
        box.max.x - playerBox.min.x,
        playerBox.max.x - box.min.x
      );

      const overlapY = Math.min(
        box.max.y - playerBox.min.y,
        playerBox.max.y - box.min.y
      );

      const overlapZ = Math.min(
        box.max.z - playerBox.min.z,
        playerBox.max.z - box.min.z
      );

      const minOverlap = Math.min(
        overlapX,
        overlapY,
        overlapZ
      );

      const isAbovePlatform = pos.y >= box.max.y - 0.3;

      if (
        minOverlap === overlapY &&
        pos.y < box.min.y &&
        this.velocity.y > 0
      ) {
        pos.y = box.min.y - this.playerRadius;
        this.velocity.y = 0;
        this.jumpHeld = false;
        continue;
      }

      if (
        (minOverlap === overlapY || isAbovePlatform) &&
        pos.y >= box.max.y - 0.1 &&
        this.velocity.y <= 0
      ) {
        pos.y = box.max.y + this.playerRadius;
        this.velocity.y = 0;
        grounded = true;
        this.canJump = true;
        this.jumpHeld = false;
        continue;
      }

      if (
        (minOverlap === overlapX || minOverlap === overlapZ) &&
        !isAbovePlatform
      ) {
        if (overlapX < overlapZ) {
          if (pos.x < collider.position.x) {
            pos.x -= overlapX;
            this.wallNormal.set(-1, 0, 0);
          } else {
            pos.x += overlapX;
            this.wallNormal.set(1, 0, 0);
          }

          // Only stop movement when actually moving into the wall.
          if (this.moveVelocity.dot(this.wallNormal) < 0) {
            this.moveVelocity.x = 0;
          }

        } else {
          if (pos.z < collider.position.z) {
            pos.z -= overlapZ;
            this.wallNormal.set(0, 0, -1);
          } else {
            pos.z += overlapZ;
            this.wallNormal.set(0, 0, 1);
          }

          // Only stop movement when actually moving into the wall.
          if (this.moveVelocity.dot(this.wallNormal) < 0) {
            this.moveVelocity.z = 0;
          }
        }
      }
    }

    if (grounded) {
      this.isWallSliding = false;
      this.isWallClinging = false;
    }

    if (pos.y < -20) {
      if (this.lastCheckpoint) {
        this.player.position.copy(this.lastCheckpoint);
      } else {
        this.player.position.set(0, 5, 0);
      }

      this.velocity.set(0, 0, 0);
      this.moveVelocity.set(0, 0, 0);

      this.isWallRunning = false;
      this.isWallSliding = false;
      this.isWallClinging = false;

      this.wallRunTimer = 0;
      this.wallJumpLockTimer = 0;
      this.wallJumpCooldown = 0;
      this.wallJumpStaminaTimer = 0;
      this.wallJumpMovementLockTimer = 0;
      this.isTouchingWall = false;

      this.wallJumpDrainTarget = this.maxStamina;
      this.respawnRefill = true;
    }
  },

  getHalfHeight(object) {
    return (
      object.geometry.parameters.height / 2
    );
  },

  // ==============================
  // CAMERA
  // ==============================
  updateCamera(delta) {
    this.cameraPitch = Math.max(
      -1,
      Math.min(0.8, this.cameraPitch)
    );

    const horizontalDistance =
      Math.cos(this.cameraPitch) *
      this.cameraDistance;

    const verticalOffset =
      Math.sin(this.cameraPitch) *
      this.cameraDistance;

    const yaw = this.cameraRotation;

    const desiredPosition = new THREE.Vector3(
      this.player.position.x -
        Math.sin(yaw) * horizontalDistance,

      this.player.position.y +
        this.cameraHeight +
        verticalOffset,

      this.player.position.z -
        Math.cos(yaw) * horizontalDistance
    );

    const origin = new THREE.Vector3(
      this.player.position.x,
      this.player.position.y + 1,
      this.player.position.z
    );

    const direction = desiredPosition
      .clone()
      .sub(origin)
      .normalize();

    const raycaster = new THREE.Raycaster(
      origin,
      direction,
      0,
      this.cameraDistance
    );

    const hits = raycaster.intersectObjects(
      this.colliders,
      false
    );

    if (hits.length > 0) {
      const hit = hits[0];

      desiredPosition.copy(hit.point);

      desiredPosition.add(
        direction.clone().multiplyScalar(-0.3)
      );
    }

    this.cameraTargetPosition.lerp(
      desiredPosition,
      Math.min(1, delta * this.cameraSmoothness)
    );

    const horizontalSpeed =
      new THREE.Vector3(
        this.moveVelocity.x,
        0,
        this.moveVelocity.z
      ).length();

    const maxSpeed =
      this.maxSpeed * this.sprintMultiplier;

    const speed01 =
      THREE.MathUtils.clamp(
        horizontalSpeed / maxSpeed,
        0,
        1
      );

    const speedCurve =
      Math.pow(speed01, 1.5);

    const baseFov = 75;
    const maxFov = 88;

    const targetFov =
      baseFov + (maxFov - baseFov) * speedCurve;

    this.camera.fov +=
      (targetFov - this.camera.fov) *
      delta *
      6;

    this.camera.updateProjectionMatrix();

    let finalPos =
      this.cameraTargetPosition.clone();

    if (this.cameraShake > 0.001) {
      finalPos.x += (Math.random() - 0.5) * this.cameraShake;
      finalPos.y += (Math.random() - 0.5) * this.cameraShake;
      finalPos.z += (Math.random() - 0.5) * this.cameraShake;

      this.cameraShake *= 0.9;
    }

    this.camera.position.copy(finalPos);

    this.camera.lookAt(
      this.player.position.x,
      this.player.position.y + 1,
      this.player.position.z
    );
  },

  // ==============================
  // LOOP
  // ==============================
  update(delta) {
    this.levelStartTriggerGrace = Math.max(0, (this.levelStartTriggerGrace || 0) - delta);
    if (this.wallJumpDrainTarget !== undefined) {
      this.stamina = THREE.MathUtils.lerp(
        this.stamina,
        this.wallJumpDrainTarget,
        0.25
      );

      if (Math.abs(this.stamina - this.wallJumpDrainTarget) < 0.1) {
        this.stamina = this.wallJumpDrainTarget;
        this.wallJumpDrainTarget = undefined;
      }
    }
    this.updateStaminaUI();
    this.updateCheckpointHUD();

    if (this.sun && this.player) {
      const targetX = this.player.position.x;
      const targetZ = this.player.position.z;

      this.sun.position.x = targetX + 25;
      this.sun.position.z = targetZ + 20;

      this.sun.target.position.set(targetX, 0, targetZ);
      this.sun.target.updateMatrixWorld();
    }

    if (Array.isArray(this.goalTriggers)) {
      this.goalTriggers = this.goalTriggers.filter((trigger) => {
        if (trigger && !this.scene.children.includes(trigger)) {
          if (trigger.geometry) trigger.geometry.dispose();
          if (trigger.material) trigger.material.dispose();
          return false;
        }
        return true;
      });
    } else if (this.goalTrigger && !this.scene.children.includes(this.goalTrigger)) {
      if (this.goalTrigger.geometry) this.goalTrigger.geometry.dispose();
      if (this.goalTrigger.material) this.goalTrigger.material.dispose();
      this.goalTrigger = null;
    }

    this.wallJumpLockTimer = Math.max(0, (this.wallJumpLockTimer || 0) - delta);
    this.wallJumpCooldown = Math.max(0, (this.wallJumpCooldown || 0) - delta);
    this.wallJumpMovementLockTimer = Math.max(0, (this.wallJumpMovementLockTimer || 0) - delta);
    this.wallJumpStaminaCooldown = Math.max(0, (this.wallJumpStaminaCooldown || 0) - delta);

    this.playerRadius = this.playerHeight / 2;

    // Branching for menu / editor / orbit camera
    if (typeof this.isMenu === "function" && this.isMenu()) {
      this.updateMenuCamera(delta);
      return;
    }

    if (typeof this.isEditor === "function" && this.isEditor()) {
      this.updateEditor(delta);
      return;
    }

    if (typeof this.isPaused === "function" && this.isPaused()) {
      this.updateGravity(delta);
      this.checkCollisions();
      this.checkGoalTrigger();
      this.updateCamera(delta);
      return;
    }

    if (typeof this.isPlaying === "function" && this.isPlaying()) {
      this.delta = delta;
      this.updateMovement(delta);
      this.updateGravity(delta);
      this.checkCollisions();
      this.checkGoalTrigger();
      this.updateCamera(delta);
    }
  },

  animate() {
    requestAnimationFrame(() =>
      this.animate()
    );

    const delta = Math.min(
      this.clock.getDelta(),
      0.033
    );

    this.update(delta);

    this.renderer.render(
      this.scene,
      this.camera
    );
  }
};

// ==============================
// START
// ==============================

Game.init();