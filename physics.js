import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js";

// Player movement. The player is a capsule (radius 0.5, height 2) that collides
// with the actual triangles of every block, so ramps and rotated blocks work.
const RADIUS = 0.5;
const OFFSETS = [-0.5, 0, 0.5];
const WALKABLE = 0.55;          // minimum surface normal Y that counts as ground
const MAX_SPEED = 40;
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

function colliderData(mesh) {
  if (mesh.userData.phys) return mesh.userData.phys;
  mesh.updateMatrixWorld(true);
  const pos = mesh.geometry.attributes.position, index = mesh.geometry.index;
  const count = index ? index.count : pos.count;
  const vertex = (i) => new THREE.Vector3()
    .fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
  const triangles = [];
  for (let i = 0; i < count; i += 3) triangles.push(new THREE.Triangle(vertex(i), vertex(i + 1), vertex(i + 2)));
  const box = new THREE.Box3().setFromObject(mesh, true);
  return (mesh.userData.phys = { triangles, box });
}

export const physics = {
  grounded: false,
  isSliding: false,
  groundNormal: new THREE.Vector3(0, 1, 0),
  noSnapTimer: 0,
  lungeTimer: 0,

  respawn() {
    const point = this.lastCheckpoint || this.spawnPoint || { x: 0, y: 3, z: 0 };
    this.player.position.set(point.x, point.y, point.z);
    this.velocity.set(0, 0, 0);
    this.moveVelocity.set(0, 0, 0);
    this.isWallRunning = this.isWallSliding = this.isWallClinging = false;
    this.isTouchingWall = this.grounded = this.canJump = this.isSliding = false;
    this.wallRunTimer = this.wallJumpLockTimer = this.wallJumpCooldown = 0;
    this.wallJumpStaminaTimer = this.wallJumpMovementLockTimer = 0;
    this.jumpBufferTimer = this.coyoteTimer = this.noSnapTimer = 0;
    this.stamina = this.maxStamina;
    this.cameraTargetPosition.set(point.x, point.y + 3, point.z + 6);
  },

  updatePhysics(delta) {
    const steps = Math.max(1, Math.ceil(delta / (1 / 120)));
    for (let i = 0; i < steps; i++) this.physicsStep(delta / steps);
    this.moveVelocity.set(this.velocity.x, 0, this.velocity.z);
    this.canJump = this.grounded;

    let lowest = 0;
    for (const c of this.colliders) lowest = Math.min(lowest, colliderData(c).box.min.y);
    if (this.player.position.y < lowest - 20) this.respawn();
  },

  physicsStep(dt) {
    const v = this.velocity, pos = this.player.position, keys = this.keys;
    this.noSnapTimer = Math.max(0, this.noSnapTimer - dt);
    this.jumpBufferTimer -= dt;
    this.coyoteTimer = this.grounded ? this.coyoteTime : this.coyoteTimer - dt;

    if (!this.toggleSprintEnabled) this.isSprinting = !!keys["shift"];
    const forward = new THREE.Vector3(Math.sin(this.cameraRotation), 0, Math.cos(this.cameraRotation));
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    const wish = this.moveDirection.set(0, 0, 0);
    if (this.wallJumpLockTimer <= 0) {
      if (keys["w"]) wish.add(forward);
      if (keys["s"]) wish.sub(forward);
      if (keys["a"]) wish.add(right);
      if (keys["d"]) wish.sub(right);
      wish.normalize();
    }
    const hasInput = wish.lengthSq() > 0;

    this.updateStamina(dt);
    const sprinting = this.isSprinting && this.stamina > 0.01;
    const target = this.maxSpeed * (sprinting ? this.sprintMultiplier : 1);
    const h = new THREE.Vector3(v.x, 0, v.z);
    const speed = h.length();
    const n = this.groundNormal;
    const slope = Math.hypot(n.x, n.z);
    this.isSliding = this.grounded && !!keys["c"] && (speed > 3 || slope > 0.08);

    // Turns the current velocity toward the input without losing speed.
    const steer = (rate) => {
      const length = h.length();
      if (length > 0.01) h.addScaledVector(wish, length * rate * dt).setLength(length);
    };

    if (this.isSliding) {
      h.x += this.gravity * 1.15 * n.y * n.x * dt;     // steeper = faster
      h.z += this.gravity * 1.15 * n.y * n.z * dt;
      h.multiplyScalar(Math.exp(-(slope > 0.08 ? 0.12 : 0.8) * dt));
      if (hasInput) steer(1.6);
    } else if (this.grounded) {
      if (hasInput && speed > target + 0.5 && wish.dot(h) > 0) {
        steer(5);                                      // keep momentum, bleed it off slowly
        h.setLength(THREE.MathUtils.lerp(h.length(), target, 1 - Math.exp(-1.4 * dt)));
      } else if (hasInput) {
        h.lerp(wish.clone().multiplyScalar(target), 1 - Math.exp(-this.acceleration * dt));
      } else {
        h.multiplyScalar(Math.max(0, 1 - this.friction * dt));
      }
    } else if (this.wallJumpLockTimer <= 0) {
      if (hasInput && speed > target && wish.dot(h) > 0) steer(2.5);
      else if (hasInput) h.lerp(wish.clone().multiplyScalar(target), 1 - Math.exp(-this.airAcceleration * dt));
      else h.multiplyScalar(Math.max(0, 1 - (speed > this.maxSpeed ? 0.35 : this.airFriction) * dt));
    }
    if (h.length() > MAX_SPEED) h.setLength(MAX_SPEED);
    v.x = h.x;
    v.z = h.z;

    if (this.grounded) {
      v.y = -(n.x * v.x + n.z * v.z) / n.y;            // follow the slope
    } else {
      let gravity = this.gravity;
      if (this.jumpHeld && v.y > 0) gravity *= 0.45;
      if (v.y < 0) gravity *= 1.4;
      v.y = Math.max(-55, v.y - gravity * dt);
    }

    this.handleWalls(wish, sprinting);
    this.handleJump(wish);

    const wasGrounded = this.grounded;
    pos.addScaledVector(v, dt);
    this.resolveCollisions();
    if (wasGrounded && !this.grounded && this.noSnapTimer <= 0) this.snapToGround();
    if (this.grounded) this.isWallRunning = this.isWallSliding = this.isWallClinging = false;
  },

  updateStamina(dt) {
    if (this.grounded) {
      const t = this.stamina / this.maxStamina;
      this.stamina += (1 - t * t) * 1.3 * this.maxStamina * dt;
    }
    if (this.wallJumpStaminaTimer > 0) {
      this.stamina -= this.wallJumpDrainRate * dt;
      this.wallJumpStaminaTimer = Math.max(0, this.wallJumpStaminaTimer - dt);
    } else if (this.isWallRunning) {
      this.stamina -= this.wallRunDrain * dt;
      this.wallRunTimer -= dt;
    } else if (this.isWallClinging) {
      this.stamina -= this.wallClingDrain * dt;
    } else if (this.isWallSliding) {
      this.stamina -= this.wallSlideDrain * dt;
    }
    this.stamina = THREE.MathUtils.clamp(this.stamina, 0, this.maxStamina);
    if (this.stamina <= 0.01 || this.wallRunTimer <= 0 || !this.isSprinting) this.isWallRunning = false;
  },

  findWall() {
    const ray = this.wallRay || (this.wallRay = new THREE.Raycaster());
    ray.far = 0.85;
    let best = null;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      ray.set(this.player.position, new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)));
      const hit = ray.intersectObjects(this.colliders, false)[0];
      if (!hit || (best && hit.distance >= best.distance)) continue;
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (Math.abs(normal.y) > 0.3) continue;
      normal.y = 0;
      best = { distance: hit.distance, normal: normal.normalize() };
    }
    return best;
  },

  handleWalls(wish, sprinting) {
    const wall = this.grounded || this.wallJumpMovementLockTimer > 0 ? null : this.findWall();
    this.isTouchingWall = !!wall;
    this.isWallClinging = this.isWallSliding = false;
    if (!wall) { this.isWallRunning = false; return; }
    this.wallNormal.copy(wall.normal);
    if (this.stamina <= 0.01 || this.wallJumpStaminaTimer > 0) return;

    const v = this.velocity;
    const toward = wish.dot(wall.normal) < -0.5;
    if (sprinting && toward) {
      if (!this.isWallRunning) { this.isWallRunning = true; this.wallRunTimer = this.wallRunDuration; }
      v.y = Math.max(v.y, this.wallRunUpSpeed);
    } else if (this.isWallRunning) {
      return;
    } else if (toward) {
      this.isWallClinging = true;
      v.y = Math.max(v.y, -this.wallClingSpeed);
    } else {
      this.isWallSliding = true;
      v.y = Math.max(v.y, -this.wallSlideSpeed);
    }
  },

  groundBelow(x, z, reach) {
    const ray = this.groundRay || (this.groundRay = new THREE.Raycaster());
    ray.far = reach;
    ray.set(new THREE.Vector3(x, this.player.position.y, z), DOWN);
    const hit = ray.intersectObjects(this.colliders, false)[0];
    if (!hit) return null;
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    return { point: hit.point, normal };
  },

  handleJump(wish) {
    if (this.jumpBufferTimer <= 0) return;
    const v = this.velocity, pos = this.player.position;

    if (!this.grounded && this.isTouchingWall && this.wallJumpCooldown <= 0 && this.stamina >= this.staminaCostJump) {
      const n = this.wallNormal;
      const along = new THREE.Vector3(v.x, 0, v.z);
      along.addScaledVector(n, -along.dot(n));         // keep speed along the wall
      v.set(along.x + n.x * this.wallJumpSideForce, this.wallJumpForce, along.z + n.z * this.wallJumpSideForce);
      pos.addScaledVector(n, this.wallJumpPushOut);
      this.wallJumpStaminaTimer = this.wallJumpStaminaDuration;
      this.wallJumpCooldown = this.wallJumpCooldownTime;
      this.wallJumpLockTimer = 0.25;
      this.wallJumpMovementLockTimer = 0.12;
    } else if (this.coyoteTimer > 0 && !this.isWallRunning) {
      const speed = Math.hypot(v.x, v.z);
      // Lunge: a fast jump right at the edge of a platform throws you forward.
      const atEdge = !this.grounded || (speed > 0 &&
        !this.groundBelow(pos.x + v.x / speed * 1.2, pos.z + v.z / speed * 1.2, 2.2));
      v.y = this.jumpStrength + Math.max(0, v.y) * 0.6;
      let boost = this.isSliding ? 1.08 : 1;
      if (atEdge && speed >= 8) { boost = 1.35; v.y += 1; this.lungeTimer = 0.7; }
      v.x *= boost;
      v.z *= boost;
    } else {
      return;
    }
    this.jumpBufferTimer = this.coyoteTimer = 0;
    this.noSnapTimer = 0.15;
    this.grounded = this.isSliding = false;
    this.isWallRunning = this.isWallSliding = this.isWallClinging = false;
  },

  resolveCollisions() {
    const pos = this.player.position, v = this.velocity;
    const center = new THREE.Vector3(), closest = new THREE.Vector3(), push = new THREE.Vector3();
    const ground = new THREE.Vector3();
    this.grounded = false;

    for (let pass = 0; pass < 3; pass++) {
      for (const collider of this.colliders) {
        const { triangles, box } = colliderData(collider);
        if (pos.x + RADIUS < box.min.x || pos.x - RADIUS > box.max.x ||
            pos.z + RADIUS < box.min.z || pos.z - RADIUS > box.max.z ||
            pos.y + 1 < box.min.y || pos.y - 1.05 > box.max.y) continue;

        for (const offset of OFFSETS) {
          for (const triangle of triangles) {
            center.set(pos.x, pos.y + offset, pos.z);
            triangle.closestPointToPoint(center, closest);
            push.subVectors(center, closest);
            const distance = push.length();
            if (distance >= RADIUS - 1e-4 || distance < 1e-6) continue;
            push.divideScalar(distance);
            const depth = RADIUS - distance;

            if (push.y > WALKABLE) {
              pos.y += depth / push.y;
              this.grounded = true;
              ground.add(push);
              this.jumpHeld = this.jumpHeld && this.jumpBufferTimer > 0;
            } else {
              pos.addScaledVector(push, depth);
              if (push.y < -0.5) this.jumpHeld = false;
            }
            const into = v.dot(push);
            if (into < 0) v.addScaledVector(push, -into);
          }
        }
      }
    }
    this.groundNormal.copy(this.grounded ? ground.normalize() : UP);
  },

  snapToGround() {
    const pos = this.player.position;
    const below = this.groundBelow(pos.x, pos.z, 2);
    if (!below || below.normal.y < WALKABLE) return;
    const y = below.point.y + RADIUS / below.normal.y + 0.5;
    if (pos.y - y > 0.35 || pos.y - y < -0.05) return;
    pos.y = y;
    this.grounded = true;
    this.groundNormal.copy(below.normal);
  }
};
