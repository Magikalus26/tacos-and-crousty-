/**
 * controls.js — Contrôles tactiles multipoints (iPhone 16e Safari iOS)
 * + support complet clavier ZQSD/WASD + souris en parallèle.
 */
import * as THREE from 'three';

export class FirstPersonControls {
  constructor(camera, canvas, { onInteract, onFirstGesture } = {}) {
    this.camera = camera;
    this.canvas = canvas;
    this.onInteract = onInteract || (() => {});
    this.onFirstGesture = onFirstGesture || (() => {});

    this.camera.rotation.order = 'YXZ';
    this.yaw = 0; // Regarde initialement vers -Z (le comptoir client)
    this.pitch = -0.14;
    this.eyeHeight = 1.56;
    this.moveSpeed = 2.15;

    // Limites de déplacement à l'intérieur de la cuisine (entre les plans de travail)
    this.bounds = {
      minX: -1.24,
      maxX: 1.18,
      minZ: -0.78,
      maxZ: 0.84,
    };

    // État clavier
    this.keys = new Set();

    // État tactile multipoints
    this.leftTouchId = null;
    this.leftOrigin = { x: 0, y: 0 };
    this.joyVec = { x: 0, y: 0 };
    this.joyMaxRadius = 46;

    this.rightTouchId = null;
    this.rightLast = { x: 0, y: 0 };
    this.rightStartTime = 0;
    this.rightTotalMove = 0;

    // État souris bureau (Pointer Lock optionnel via double-clic + glisser-regarder fluide)
    this.mouseDown = false;
    this.mouseStartTime = 0;
    this.mouseTotalMove = 0;
    this._lastMouseDragDist = 0;
    this._lastMouseInteractAt = -1000;
    this.mouseLast = { x: 0, y: 0 };
    this.lastTouchTime = -1000;

    // Feedback marche (balancement caméra & objet tenu)
    this.walkTime = 0;
    this.moveMagnitude = 0;

    this.joyEl = document.getElementById('touch-joystick');
    this.knobEl = document.getElementById('touch-knob');

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._delta = new THREE.Vector3();

    this._bindEvents();
    this._applyRotation();
  }

  _applyRotation() {
    this.pitch = Math.max(-1.28, Math.min(1.18, this.pitch));
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  _bindEvents() {
    // --- Tactile multipoints (iOS Safari) ---
    this.canvas.addEventListener('touchstart', (e) => this._onTouchStart(e), { passive: false });
    this.canvas.addEventListener('touchmove', (e) => this._onTouchMove(e), { passive: false });
    this.canvas.addEventListener('touchend', (e) => this._onTouchEnd(e), { passive: false });
    this.canvas.addEventListener('touchcancel', (e) => this._onTouchEnd(e), { passive: false });

    // Empêche le geste pinch-zoom Safari iOS
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

    // --- Souris bureau ---
    this.canvas.addEventListener('mousedown', (e) => {
      if (performance.now() - this.lastTouchTime < 500 || e.button !== 0) return;
      this.onFirstGesture();
      if (document.pointerLockElement === this.canvas) {
        this._lastMouseInteractAt = performance.now();
        this.onInteract();
        return;
      }
      this.mouseDown = true;
      this.mouseStartTime = performance.now();
      this.mouseTotalMove = 0;
      this._lastMouseDragDist = 0;
      this.mouseLast.x = e.clientX;
      this.mouseLast.y = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.canvas) {
        const sens = 0.0022;
        this.yaw -= e.movementX * sens;
        this.pitch -= e.movementY * sens;
        this._applyRotation();
        return;
      }
      if (!this.mouseDown) return;
      const dx = e.clientX - this.mouseLast.x;
      const dy = e.clientY - this.mouseLast.y;
      this.mouseLast.x = e.clientX;
      this.mouseLast.y = e.clientY;
      this.mouseTotalMove += Math.hypot(dx, dy);

      const sens = 0.0038;
      this.yaw -= dx * sens;
      this.pitch -= dy * sens;
      this._applyRotation();
    });

    window.addEventListener('mouseup', (e) => {
      if (performance.now() - this.lastTouchTime < 500 || e.button !== 0 || !this.mouseDown) return;
      this.mouseDown = false;
      this._lastMouseDragDist = this.mouseTotalMove;
      if (this.mouseTotalMove < 12) {
        this._lastMouseInteractAt = performance.now();
        this.onInteract();
      }
    });

    // Repli click (si mousedown/mouseup synthétisés séparément), dédoublonné proprement
    this.canvas.addEventListener('click', (e) => {
      const now = performance.now();
      if (now - this.lastTouchTime < 500 || e.button !== 0) return;
      if (now - this._lastMouseInteractAt < 120) return;
      if (this._lastMouseDragDist >= 12) {
        this._lastMouseDragDist = 0;
        return;
      }
      this.onFirstGesture();
      this._lastMouseInteractAt = now;
      this.onInteract();
    });

    // Double-clic bureau : active le mode Pointer Lock FPS optionnel
    this.canvas.addEventListener('dblclick', () => {
      if (performance.now() - this.lastTouchTime < 500) return;
      if (this.canvas.requestPointerLock && document.pointerLockElement !== this.canvas) {
        try {
          const p = this.canvas.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Ignore si non supporté
        }
      }
    });

    // --- Clavier ZQSD (AZERTY) + WASD (QWERTY) + Flèches ---
    window.addEventListener('keydown', (e) => {
      this.onFirstGesture();
      this.keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'Space') {
        if (!e.repeat) {
          e.preventDefault();
          this.onInteract();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this._resetLeftJoystick();
      this.rightTouchId = null;
    });
  }

  _onTouchStart(e) {
    e.preventDefault();
    this.lastTouchTime = performance.now();
    this.onFirstGesture();

    const halfW = window.innerWidth * 0.5;
    for (const t of e.changedTouches) {
      if (t.clientX < halfW && this.leftTouchId === null) {
        this.leftTouchId = t.identifier;
        this.leftOrigin.x = t.clientX;
        this.leftOrigin.y = t.clientY;
        this.joyVec.x = 0;
        this.joyVec.y = 0;
        if (this.joyEl) {
          this.joyEl.style.left = `${t.clientX}px`;
          this.joyEl.style.top = `${t.clientY}px`;
          this.joyEl.classList.add('active');
          this.knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
        }
      } else if (t.clientX >= halfW && this.rightTouchId === null) {
        this.rightTouchId = t.identifier;
        this.rightLast.x = t.clientX;
        this.rightLast.y = t.clientY;
        this.rightStartTime = performance.now();
        this.rightTotalMove = 0;
      }
    }
  }

  _onTouchMove(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === this.leftTouchId) {
        const dx = t.clientX - this.leftOrigin.x;
        const dy = t.clientY - this.leftOrigin.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, this.joyMaxRadius);
        const angle = Math.atan2(dy, dx);
        const ox = Math.cos(angle) * clamped;
        const oy = Math.sin(angle) * clamped;

        if (this.knobEl) {
          this.knobEl.style.transform = `translate3d(${ox}px, ${oy}px, 0px)`;
        }

        if (dist < 6) {
          this.joyVec.x = 0;
          this.joyVec.y = 0;
        } else {
          const norm = (clamped - 6) / (this.joyMaxRadius - 6);
          this.joyVec.x = Math.cos(angle) * norm;
          this.joyVec.y = Math.sin(angle) * norm;
        }
      } else if (t.identifier === this.rightTouchId) {
        const dx = t.clientX - this.rightLast.x;
        const dy = t.clientY - this.rightLast.y;
        this.rightLast.x = t.clientX;
        this.rightLast.y = t.clientY;
        this.rightTotalMove += Math.hypot(dx, dy);

        const sens = 0.0052;
        this.yaw -= dx * sens;
        this.pitch -= dy * sens;
        this._applyRotation();
      }
    }
  }

  _onTouchEnd(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === this.leftTouchId) {
        this._resetLeftJoystick();
      } else if (t.identifier === this.rightTouchId) {
        const duration = performance.now() - this.rightStartTime;
        if (duration < 360 && this.rightTotalMove < 20) {
          this.onInteract();
        }
        this.rightTouchId = null;
      }
    }
  }

  _resetLeftJoystick() {
    this.leftTouchId = null;
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    if (this.joyEl) {
      this.joyEl.classList.remove('active');
      this.knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  }

  update(dt) {
    // Combine clavier (KeyW=Z AZERTY / W QWERTY, KeyA=Q / A, KeyS=S, KeyD=D) + joystick tactile
    let inputX = this.joyVec.x;
    let inputZ = this.joyVec.y; // +1 = reculer, -1 = avancer

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;

    const len = Math.hypot(inputX, inputZ);
    if (len > 1) {
      inputX /= len;
      inputZ /= len;
    }

    this.moveMagnitude = Math.min(1, len);

    if (this.moveMagnitude > 0.01) {
      this._forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      this._delta
        .set(0, 0, 0)
        .addScaledVector(this._forward, -inputZ * this.moveSpeed * dt)
        .addScaledVector(this._right, inputX * this.moveSpeed * dt);

      this.camera.position.x = THREE.MathUtils.clamp(
        this.camera.position.x + this._delta.x,
        this.bounds.minX,
        this.bounds.maxX
      );
      this.camera.position.z = THREE.MathUtils.clamp(
        this.camera.position.z + this._delta.z,
        this.bounds.minZ,
        this.bounds.maxZ
      );

      this.walkTime += dt * 9.5;
      const bob = Math.sin(this.walkTime) * 0.018 * this.moveMagnitude;
      this.camera.position.y += (this.eyeHeight + bob - this.camera.position.y) * Math.min(1, dt * 12);
    } else {
      this.camera.position.y += (this.eyeHeight - this.camera.position.y) * Math.min(1, dt * 10);
    }
  }
}
