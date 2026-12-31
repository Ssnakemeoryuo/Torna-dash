import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js";

// The runner model, its animation, and the speed (wind) lines.
const WIND_COUNT = 70;

export const character = {
  createPlayer() {
    const material = new THREE.MeshStandardMaterial({ color: 0xff1010, emissive: 0x6a0000, roughness: 0.45 });
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const part = (parent, geometry, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const joint = (parent, x, y, z) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      parent.add(group);
      return group;
    };
    const bone = (radius, length) => new THREE.CapsuleGeometry(radius, length - radius, 4, 10);

    const hips = joint(body, 0, -0.08, 0);
    part(hips, new THREE.SphereGeometry(0.17, 14, 10), 0, 0, 0).scale.set(1.15, 0.85, 0.85);
    const spine = joint(hips, 0, 0.04, 0);
    part(spine, new THREE.CylinderGeometry(0.27, 0.15, 0.56, 14), 0, 0.3, 0).scale.z = 0.65;
    part(spine, new THREE.SphereGeometry(0.27, 14, 10), 0, 0.55, 0).scale.set(1, 0.5, 0.65);
    part(spine, new THREE.SphereGeometry(0.19, 18, 14), 0, 0.87, 0).scale.set(0.9, 1.1, 0.95);

    const limbs = {};
    for (const [side, s] of [["l", 1], ["r", -1]]) {
      const shoulder = joint(spine, 0.33 * s, 0.53, 0);
      part(shoulder, bone(0.085, 0.34), 0, -0.17, 0);
      const elbow = joint(shoulder, 0, -0.34, 0);
      part(elbow, bone(0.07, 0.34), 0, -0.17, 0);
      const hip = joint(hips, 0.14 * s, -0.04, 0);
      part(hip, bone(0.11, 0.42), 0, -0.21, 0);
      const knee = joint(hip, 0, -0.43, 0);
      part(knee, bone(0.09, 0.4), 0, -0.2, 0);
      part(knee, new THREE.BoxGeometry(0.16, 0.09, 0.3), 0, -0.41, 0.07);
      limbs[side] = { shoulder, elbow, hip, knee };
    }

    this.player = root;
    this.rig = { body, hips, spine, limbs, phase: 0, time: 0, rollRotation: 0 };
    root.position.set(0, 3, 0);
    this.scene.add(root);
    this.createWindLines();
  },

  animateCharacter(delta) {
    const rig = this.rig;
    if (!rig) return;
    const v = this.moveVelocity, speed = Math.hypot(v.x, v.z);
    rig.time += delta;
    rig.phase += delta * Math.min(24, speed * 1.05);

    if (this.isRolling) {
      rig.rollRotation += delta * (5.5 + Math.max(0, speed - 18) * 0.42);
    } else {
      const settledRoll = Math.round(rig.rollRotation / (Math.PI * 2)) * Math.PI * 2;
      rig.rollRotation += (settledRoll - rig.rollRotation) * Math.min(1, delta * 10);
    }
    rig.body.rotation.x = rig.rollRotation;

    const onWall = this.isWallRunning || this.isWallClinging || this.isWallSliding;
    let heading = null;
    if (onWall) heading = Math.atan2(-this.wallNormal.x, -this.wallNormal.z);
    else if (speed > 0.8) heading = Math.atan2(v.x, v.z);
    if (heading !== null) {
      const turn = Math.atan2(Math.sin(heading - this.player.rotation.y), Math.cos(heading - this.player.rotation.y));
      this.player.rotation.y += turn * Math.min(1, delta * 14);
    }

    // Angles: lean, hip height, then [shoulder, elbow, hip, knee] for each side.
    let lean = 0.04, height = 0, l, r;
    const s = Math.sin(rig.phase), c = Math.cos(rig.phase);
    if (this.isMantling) {
      lean = -0.55; height = 0.05;
      l = [-2.2, -0.8, -1.1, 1.4]; r = [-2.2, -0.8, -1.1, 1.4];
    } else if (this.isRolling) {
      lean = -0.2; height = -0.48;
      l = [0.8, -1.25, -1.5, 2.0]; r = [0.8, -1.25, -1.5, 2.0];
    } else if (this.isSliding) {
      lean = -0.85; height = -0.55;
      l = [0.9, -0.3, -1.45, 0.15]; r = [-0.5, -0.9, -0.9, 1.5];
    } else if (this.isWallRunning) {
      lean = 0.1;
      l = [-2.4 + s, -0.5, -0.6 + s, 1 - c * 0.6]; r = [-2.4 - s, -0.5, -0.6 - s, 1 + c * 0.6];
    } else if (onWall) {
      l = [-2.6, -0.3, -0.5, 1]; r = [-2.2, -0.6, -0.2, 0.5];
    } else if (!this.grounded) {
      lean = 0.2;
      const rising = this.velocity.y > 0;
      l = [rising ? -2 : -0.9, -0.5, -1, 1.4]; r = [rising ? 0.5 : -0.9, -0.8, 0.2, 0.7];
    } else if (speed > 0.8) {
      const swing = Math.min(1.05, speed / 12);
      lean = Math.min(0.4, speed * 0.02);
      height = Math.abs(c) * 0.06;
      l = [s * swing, -1.2, -s * swing, Math.max(0, c) * 1.5 * swing + 0.1];
      r = [-s * swing, -1.2, s * swing, Math.max(0, -c) * 1.5 * swing + 0.1];
    } else {
      const breathe = Math.sin(rig.time * 2) * 0.03;
      l = [breathe, -0.15, 0, 0.05]; r = [breathe, -0.15, 0, 0.05];
    }

    const k = Math.min(1, delta * 16);
    const ease = (object, axis, value) => { object[axis] += (value - object[axis]) * k; };
    ease(rig.spine.rotation, "x", lean);
    ease(rig.body.position, "y", height);
    for (const [limb, a, out] of [[rig.limbs.l, l, 0.12], [rig.limbs.r, r, -0.12]]) {
      ease(limb.shoulder.rotation, "x", a[0]);
      ease(limb.shoulder.rotation, "z", out);
      ease(limb.elbow.rotation, "x", a[1]);
      ease(limb.hip.rotation, "x", a[2]);
      ease(limb.knee.rotation, "x", a[3]);
    }
  },

  createWindLines() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(WIND_COUNT * 6), 3));
    const material = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      fog: false
    });
    this.windLines = new THREE.LineSegments(geometry, material);
    this.windLines.frustumCulled = false;
    this.windLines.renderOrder = 1000;
    this.windSeeds = Array.from({ length: WIND_COUNT }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 0.68 + Math.random() * 0.42,
      offset: Math.random()
    }));
    this.windTravel = 0;
    // Parent to the camera so the streaks stay in the viewport, not around the runner.
    this.camera.add(this.windLines);
  },

  updateWindLines(delta) {
    const lines = this.windLines;
    if (!lines || !this.camera) return;

    const speed = this.velocity.length();
    const strength = this.isPlaying()
      ? THREE.MathUtils.clamp((speed - 14) / 28, 0, 1)
      : 0;
    lines.visible = strength > 0;
    if (!strength || this.isPaused()) return;
    lines.material.opacity = 0.18 + strength * 0.62;

    const depth = 8;
    const halfHeight = depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const halfWidth = halfHeight * this.camera.aspect;
    this.windTravel += delta * (1.1 + speed * 0.075);

    const attribute = lines.geometry.attributes.position;
    const zOffset = (0.35 + strength * 1.8);
    this.windSeeds.forEach((seed, i) => {
      const progress = (seed.offset + this.windTravel) % 1;
      const z = -13 + progress * 8;
      const x = Math.cos(seed.angle) * seed.radius * halfWidth;
      const y = Math.sin(seed.angle) * seed.radius * halfHeight;
      attribute.setXYZ(i * 2, x, y, z);
      attribute.setXYZ(i * 2 + 1, x * 0.94, y * 0.94, z - zOffset);
    });
    attribute.needsUpdate = true;
  }
};
