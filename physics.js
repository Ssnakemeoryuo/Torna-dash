import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js";

// Player movement. The player is a capsule (radius 0.5, height 2) that collides
// with the actual triangles of every block, so ramps and rotated blocks work.
const RADIUS = 0.5;
const OFFSETS = [-0.5, 0, 0.5];
const WALKABLE = 0.55;          // minimum surface normal Y that counts as ground
const MAX_SPEED = 32;
const MAX_SLIDE_SPEED = 26;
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
  isRolling: false,
  isMantling: false,
  mantleTimer: 0,
  mantleCooldown: 0,
  mantleDuration: 0.28,
  mantleStart: null,
  mantleEnd: null,
  mantleDirection: new THREE.Vector3(),
  mantleCarrySpeed: 0,
  slideAcceleration: 13.5,
  slideSteering: 3.2,
  slideBrakeAcceleration: 30,
  slideFriction: 0.18,
  groundBrakeAcceleration: 30,
  airBrakeAcceleration: 12,
  airSteering: 8,
  rollSpeedThreshold: 18,
  rollAccelerationThreshold: 0.6,

  respawn() {
    const point = this.lastCheckpoint || this.spawnPoint || { x: 0, y: 3, z: 0 };
    this.player.position.set(point.x, point.y, point.z);
    this.velocity.set(0, 0, 0);
    this.moveVelocity.set(0, 0, 0);
    this.isWallRunning = this.isWallSliding = this.isWallClinging = false;
    this.isTouchingWall = this.grounded = this.canJump = this.isSliding = false;
    this.isRolling = this.isMantling = false;
    this.mantleTimer = this.mantleCooldown = 0;
    this.mantleStart = this.mantleEnd = null;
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
    this.mantleCooldown = Math.max(0, this.mantleCooldown - dt);
    if (this.isMantling) {
      this.updateMantle(dt);
      return;
    }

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
    this.isSliding = this.grounded && !!keys["c"] && (speed > 1.5 || slope > 0.06);

    const turnTowardInput = (rate) => {
      const length = h.length();
      if (!hasInput || length < 0.01) return;
      const direction = h.clone().multiplyScalar(1 / length);
      direction.lerp(wish, THREE.MathUtils.clamp(rate * dt, 0, 1)).normalize();
      h.copy(direction.multiplyScalar(length));
    };
    const brake = (amount) => {
      const length = h.length();
      if (length > 0.001) h.multiplyScalar(Math.max(0, length - amount * dt) / length);
    };

    if (this.isSliding) {
      // A slide is a speed-building stance: downhill gravity and forward input
      // add velocity, while reverse input acts as a strong, deliberate brake.
      h.x += -n.x * n.y * this.gravity * 1.1 * dt;
      h.z += -n.z * n.y * this.gravity * 1.1 * dt;
      const alignment = h.lengthSq() > 0.01 ? wish.dot(h.clone().normalize()) : 1;

      if (hasInput && alignment < -0.4) {
        brake(this.slideBrakeAcceleration);
        turnTowardInput(1.6);
      } else if (hasInput) {
        h.addScaledVector(wish, this.slideAcceleration * dt);
        turnTowardInput(this.slideSteering);
      }

      const slideDrag = slope > 0.08 ? 0.42 : (hasInput ? this.slideFriction : this.friction);
      h.multiplyScalar(Math.exp(-slideDrag * dt));
      if (h.length() > MAX_SLIDE_SPEED) h.setLength(MAX_SLIDE_SPEED);
    } else if (this.grounded) {
      const alignment = h.lengthSq() > 0.01 ? wish.dot(h.clone().normalize()) : 1;
      if (hasInput && speed > 0.5 && alignment < -0.4) {
        brake(this.groundBrakeAcceleration);
      } else if (hasInput) {
        if (h.length() < target) {
          h.addScaledVector(wish, this.acceleration * dt);
          if (h.length() > target) h.setLength(target);
        } else {
          // Retain earned speed while allowing the player to redirect it.
          turnTowardInput(7);
        }
      } else {
        h.multiplyScalar(Math.exp(-this.friction * dt));
      }
    } else if (this.wallJumpLockTimer <= 0) {
      const alignment = h.lengthSq() > 0.01 ? wish.dot(h.clone().normalize()) : 1;
      if (hasInput && speed > 0.5 && alignment < -0.4) {
        brake(this.airBrakeAcceleration);
        turnTowardInput(this.airSteering * 0.45);
      } else if (hasInput) {
        h.addScaledVector(wish, this.airAcceleration * dt);
        turnTowardInput(this.airSteering);
      } else {
        h.multiplyScalar(Math.exp(-this.airFriction * dt));
      }
    }

    if (h.length() > MAX_SPEED) h.setLength(MAX_SPEED);
    const nextSpeed = h.length();
    const speedGain = (nextSpeed - speed) / Math.max(dt, 1e-5);
    this.isRolling = this.isSliding &&
      nextSpeed >= this.rollSpeedThreshold &&
      speedGain > this.rollAccelerationThreshold;

    v.x = h.x;
    v.z = h.z;

    if (this.grounded) {
      v.y = -(n.x * v.x + n.z * v.z) / Math.max(0.05, n.y);
    } else {
      let gravity = this.gravity;
      if (this.jumpHeld && v.y > 0) gravity *= 0.45;
      if (keys["c"]) gravity *= v.y < 0 ? 2.8 : 1.55;
      else if (v.y < 0) gravity *= 1.4;
      v.y = Math.max(keys["c"] ? -80 : -55, v.y - gravity * dt);
    }

    this.handleWalls(wish, sprinting);

    // Check for a ledge before collision resolution removes velocity into the wall.
    if (this.tryStartMantle()) return;

    this.handleJump(wish);
    const horizontalSpeed = Math.hypot(v.x, v.z);
    if (horizontalSpeed > MAX_SPEED) {
      const scale = MAX_SPEED / horizontalSpeed;
      v.x *= scale;
      v.z *= scale;
    }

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

  tryStartMantle() {
    if (this.isMantling || this.mantleCooldown > 0 || this.wallJumpLockTimer > 0) return false;
    if (this.velocity.y > 1.5 || this.velocity.y < -18) return false;

    const horizontal = new THREE.Vector3(this.velocity.x, 0, this.velocity.z);
    const speed = horizontal.length();
    if (speed < 4.5) return false;
    const direction = horizontal.normalize();

    const wallRay = this.mantleWallRay || (this.mantleWallRay = new THREE.Raycaster());
    const origin = this.player.position.clone();
    origin.y += 0.15;
    wallRay.set(origin, direction);
    wallRay.far = 1.35;
    const wallHits = wallRay.intersectObjects(this.colliders, false);
    const wallHit = wallHits.find((hit) => {
      if (!hit.face) return false;
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      return Math.abs(normal.y) < 0.35 && normal.dot(direction) < -0.45;
    });
    if (!wallHit) return false;

    // Look just beyond the wall face for a walkable top surface.
    const probe = this.player.position.clone().addScaledVector(direction, wallHit.distance + 0.72);
    probe.y = this.player.position.y + 2.25;
    const topRay = this.mantleTopRay || (this.mantleTopRay = new THREE.Raycaster());
    topRay.set(probe, DOWN);
    topRay.far = 3.4;
    const topHits = topRay.intersectObjects(this.colliders, false);
    const topHit = topHits.find((hit) => {
      if (!hit.face) return false;
      return hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y >= WALKABLE;
    });
    if (!topHit) return false;

    const targetY = topHit.point.y + 1.01;
    const rise = targetY - this.player.position.y;
    if (rise < 0.12 || rise > 1.65) return false;

    this.mantleStart = this.player.position.clone();
    this.mantleEnd = new THREE.Vector3(
      probe.x + direction.x * 0.22,
      targetY,
      probe.z + direction.z * 0.22
    );
    this.mantleDirection.copy(direction);
    this.mantleCarrySpeed = Math.min(MAX_SPEED, Math.max(6, speed * 0.82));
    this.mantleTimer = 0;
    this.isMantling = true;
    this.isSliding = this.isRolling = false;
    this.grounded = false;
    this.jumpBufferTimer = 0;
    this.velocity.set(0, 0, 0);
    return true;
  },

  updateMantle(dt) {
    if (!this.mantleStart || !this.mantleEnd) {
      this.isMantling = false;
      return;
    }

    this.mantleTimer += dt;
    const t = THREE.MathUtils.clamp(this.mantleTimer / this.mantleDuration, 0, 1);
    const eased = t * t * (3 - 2 * t);
    this.player.position.lerpVectors(this.mantleStart, this.mantleEnd, eased);
    this.player.position.y += Math.sin(Math.PI * t) * 0.38;

    if (t >= 1) {
      this.player.position.copy(this.mantleEnd);
      this.velocity.set(
        this.mantleDirection.x * this.mantleCarrySpeed,
        0,
        this.mantleDirection.z * this.mantleCarrySpeed
      );
      this.grounded = this.canJump = true;
      this.groundNormal.copy(UP);
      this.isMantling = this.isSliding = this.isRolling = false;
      this.mantleCooldown = 0.42;
      this.mantleStart = this.mantleEnd = null;
      this.mantleTimer = 0;
    }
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
      const atEdge = this.grounded && speed >= 10 &&
        !this.groundBelow(pos.x + v.x / speed * 1.0, pos.z + v.z / speed * 1.0, 2.2);
      v.y = this.jumpStrength + Math.max(0, v.y) * 0.6;
      let boost = this.isSliding ? 1.02 : 1;
      if (atEdge && speed >= 12) {
        boost = 1.08;
        v.y += 0.25;
        this.lungeTimer = 0.25;
      }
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
