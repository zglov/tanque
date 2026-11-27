'use strict';
/**
 * touch.js — Controles táctiles mejorados para celular.
 * Joysticks flotantes, entrada analógica suave, deadzone y smoothing.
 */
class TouchControls {
  constructor() {
    this.moveX = 0;
    this.moveY = 0;
    this.aimX = 0;
    this.aimY = 0;
    this.fireHeld = false;
    this.specialQueued = false;
    this.actions = { pd: 0, pu: 0, aq: 0, aj: 0, af: 0, vn: 0, va: 0, vt: 0 };
    this.ph = 0;
    this.ab = 0;
    this.cazBoost = 0;
    this.ameBoost = 0;
    this.atlBoost = 0;
    this.barBoost = 0;
    this.voidBoost = 0;
    this.enabled = false;
    this._moveTouchId = null;
    this._aimTouchId = null;
    this._moveEl = null;
    this._aimEl = null;
    this._moveKnob = null;
    this._aimKnob = null;
    this._buttonsEl = null;
    this._currentModelId = null;
    this._fireBtnHeld = false;
    // Smoothing
    this._smoothThrottle = 0;
    this._smoothTurn = 0;
    this._lastAimAngle = 0;
    this._initUI();
  }

  _initUI() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isSmall = window.innerWidth < 900;
    this.enabled = isTouch || isSmall;
    if (!this.enabled) return;

    const container = document.createElement('div');
    container.id = 'touch-controls';
    container.style.display = 'flex';
    container.innerHTML = `
      <div id="touch-move" class="touch-joystick touch-move">
        <div class="touch-base"></div>
        <div class="touch-knob"></div>
      </div>
      <div id="touch-aim" class="touch-joystick touch-aim">
        <div class="touch-base"></div>
        <div class="touch-knob"></div>
      </div>
      <div id="touch-buttons" class="touch-buttons"></div>
      <button id="touch-fire-btn" class="touch-fire-btn">FUEGO</button>
    `;
    document.body.appendChild(container);

    this._moveEl = container.querySelector('#touch-move');
    this._aimEl = container.querySelector('#touch-aim');
    this._moveKnob = container.querySelector('#touch-move .touch-knob');
    this._aimKnob = container.querySelector('#touch-aim .touch-knob');
    this._buttonsEl = container.querySelector('#touch-buttons');

    this._setupJoystick(this._moveEl, 'move');
    this._setupJoystick(this._aimEl, 'aim');

    const fireBtn = container.querySelector('#touch-fire-btn');
    fireBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this._fireBtnHeld = true; this.fireHeld = true; }, { passive: false });
    fireBtn.addEventListener('touchend', (e) => { e.preventDefault(); this._fireBtnHeld = false; this.fireHeld = false; }, { passive: false });
    fireBtn.addEventListener('touchcancel', () => { this._fireBtnHeld = false; this.fireHeld = false; });

    window.addEventListener('resize', () => {
      const show = ('ontouchstart' in window || navigator.maxTouchPoints > 0) || window.innerWidth < 900;
      container.style.display = show ? 'flex' : 'none';
      this.enabled = show;
    });

    // Prevenir scroll en toda la pantalla durante el juego
    document.body.style.overscrollBehavior = 'none';
  }

  _setupJoystick(el, type) {
    const knob = el.querySelector('.touch-knob');
    const base = el.querySelector('.touch-base');
    const radius = 60;
    const deadzone = 0.12;

    const getCenter = () => {
      const rect = el.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, rect };
    };

    const update = (touch) => {
      const { x: cx, y: cy } = getCenter();
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) {
        dx = (dx / dist) * radius;
        dy = (dy / dist) * radius;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      let nx = dx / radius;
      let ny = dy / radius;
      // Deadzone suave
      const mag = Math.hypot(nx, ny);
      if (mag < deadzone) {
        nx = 0; ny = 0;
      } else {
        // Remapear para que justo fuera de la deadzone empiece en 0
        const scale = (mag - deadzone) / (1 - deadzone);
        const angle = Math.atan2(ny, nx);
        nx = Math.cos(angle) * scale;
        ny = Math.sin(angle) * scale;
        // Curva para control fino a baja velocidad
        nx = Math.sign(nx) * Math.pow(Math.abs(nx), 1.2);
        ny = Math.sign(ny) * Math.pow(Math.abs(ny), 1.2);
      }
      if (type === 'move') {
        this.moveX = nx;
        this.moveY = ny;
      } else {
        this.aimX = nx;
        this.aimY = ny;
        const aimMag = Math.hypot(nx, ny);
        if (aimMag > 0.3) this.fireHeld = true;
        else if (!this._fireBtnHeld) this.fireHeld = false;
      }
    };

    const reset = () => {
      knob.style.transform = 'translate(-50%, -50%)';
      if (type === 'move') {
        this.moveX = 0; this.moveY = 0;
        this._smoothThrottle = 0;
        this._smoothTurn = 0;
      } else {
        this.aimX = 0; this.aimY = 0;
        if (!this._fireBtnHeld) this.fireHeld = false;
      }
    };

    const onStart = (e) => {
      e.preventDefault();
      const touch = e.changedTouches[0];
      if (type === 'move') {
        if (this._moveTouchId !== null) return;
        this._moveTouchId = touch.identifier;
        // Joystick flotante: mover base a donde tocó el dedo
        const size = 140;
        const x = Math.max(size/2 + 10, Math.min(window.innerWidth - size/2 - 10, touch.clientX));
        const y = Math.max(size/2 + 10, Math.min(window.innerHeight - size/2 - 10, touch.clientY));
        el.style.left = (x - size/2) + 'px';
        el.style.top = (y - size/2) + 'px';
        el.style.bottom = 'auto';
        el.style.right = 'auto';
      } else {
        if (this._aimTouchId !== null) return;
        this._aimTouchId = touch.identifier;
        const size = 140;
        const x = Math.max(size/2 + 10, Math.min(window.innerWidth - size/2 - 10, touch.clientX));
        const y = Math.max(size/2 + 10, Math.min(window.innerHeight - size/2 - 10, touch.clientY));
        el.style.left = (x - size/2) + 'px';
        el.style.top = (y - size/2) + 'px';
        el.style.bottom = 'auto';
        el.style.right = 'auto';
      }
      update(touch);
    };

    const onMove = (e) => {
      e.preventDefault();
      for (const touch of e.changedTouches) {
        if (type === 'move' && touch.identifier === this._moveTouchId) update(touch);
        else if (type === 'aim' && touch.identifier === this._aimTouchId) update(touch);
      }
    };

    const onEnd = (e) => {
      for (const touch of e.changedTouches) {
        if (type === 'move' && touch.identifier === this._moveTouchId) {
          this._moveTouchId = null;
          reset();
        } else if (type === 'aim' && touch.identifier === this._aimTouchId) {
          this._aimTouchId = null;
          reset();
        }
      }
    };

    el.addEventListener('touchstart', onStart, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
  }

  updateButtons(modelId) {
    if (!this.enabled || !this._buttonsEl) return;
    if (this._currentModelId === modelId) return;
    this._currentModelId = modelId;
    this._buttonsEl.innerHTML = '';

    const model = (window.TankModels && window.TankModels.get(modelId)) || null;
    if (!model) return;

    const addBtn = (label, onPress, onRelease) => {
      const btn = document.createElement('button');
      btn.className = 'touch-ability-btn';
      btn.textContent = label;
      btn.addEventListener('touchstart', (e) => { e.preventDefault(); onPress && onPress(); }, { passive: false });
      if (onRelease) {
        btn.addEventListener('touchend', (e) => { e.preventDefault(); onRelease(); }, { passive: false });
        btn.addEventListener('touchcancel', () => onRelease());
      }
      this._buttonsEl.appendChild(btn);
    };

    if (model.custom === 'cryo' || model.custom === 'cruzazul' || model.custom === 'america' || model.custom === 'void01' || model.custom === 'atlas' || model.custom === 'barca') {
      const label = model.custom === 'cryo' ? 'CERO' : model.custom === 'cruzazul' ? 'DESCARGA' : model.custom === 'america' ? 'FÉNIX' : model.custom === 'atlas' ? 'FURIA' : model.custom === 'barca' ? 'TIQUI-TACA' : 'NUCLEAR';
      addBtn(label, () => { this.specialQueued = true; this.actions.af++; if (model.custom === 'void01') this.actions.vn++; });
    }

    if (model.custom === 'pride') {
      addBtn('ONDA', () => { this.actions.aq++; });
      addBtn('ESCUDO', () => { this.actions.aj++; });
      addBtn('ZONA', () => { this.actions.af++; this.specialQueued = true; });
      addBtn('TURBO', () => { this.ab = 1; }, () => { this.ab = 0; });
      addBtn('CARGAR', () => { this.ph = 1; this.actions.pd++; }, () => { this.ph = 0; this.actions.pu++; });
    }

    if (model.custom === 'cruzazul') {
      addBtn('TURBO', () => { this.cazBoost = 1; }, () => { this.cazBoost = 0; });
    }

    if (model.custom === 'america') {
      addBtn('TURBO', () => { this.ameBoost = 1; }, () => { this.ameBoost = 0; });
    }

    if (model.custom === 'atlas') {
      addBtn('TURBO', () => { this.atlBoost = 1; }, () => { this.atlBoost = 0; });
    }

    if (model.custom === 'barca') {
      addBtn('TURBO', () => { this.barBoost = 1; }, () => { this.barBoost = 0; });
    }

    if (model.custom === 'void01') {
      addBtn('AIMBOT', () => { this.actions.va++; });
      addBtn('TELEPORT', () => { this.actions.vt++; });
      addBtn('TURBO', () => { this.voidBoost = 1; }, () => { this.voidBoost = 0; });
    }
  }

  getInput(state, tankId) {
    const tank = state.tanks.get(tankId);
    
    // Movimiento tipo twin-stick: el joystick izquierdo define dirección y velocidad.
    // El tanque gira hacia donde apunta el stick y avanza en esa dirección.
    const moveMag = Math.hypot(this.moveX, this.moveY);
    let throttle = 0;
    let turn = 0;
    
    if (moveMag > 0.12 && tank) {
      // Dirección deseada del movimiento
      const desiredAngle = Math.atan2(this.moveY, this.moveX);
      // Diferencia angular entre chasis actual y dirección deseada
      let diff = desiredAngle - tank.chassisAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      
      // Giro proporcional: girar hacia la dirección deseada
      // Si la diferencia es grande, girar más rápido
      const turnSpeed = MathUtil.clamp(diff * 2.5, -1, 1);
      turn = turnSpeed;
      
      // Velocidad proporcional a la magnitud del stick, pero solo si está más o menos alineado
      // Si está girando mucho, reducir velocidad para que no se vea raro
      const alignment = Math.cos(diff); // 1 = alineado, -1 = opuesto
      const speedFactor = Math.max(0, alignment) * moveMag;
      throttle = speedFactor;
      
      // Smoothing suave
      this._smoothThrottle += (throttle - this._smoothThrottle) * 0.4;
      this._smoothTurn += (turn - this._smoothTurn) * 0.4;
    } else {
      this._smoothThrottle += (0 - this._smoothThrottle) * 0.4;
      this._smoothTurn += (0 - this._smoothTurn) * 0.4;
    }
    
    if (Math.abs(this._smoothThrottle) < 0.05) this._smoothThrottle = 0;
    if (Math.abs(this._smoothTurn) < 0.05) this._smoothTurn = 0;

    throttle = MathUtil.clamp(this._smoothThrottle, -1, 1);
    turn = MathUtil.clamp(this._smoothTurn, -1, 1);

    // Mira: joystick derecho con suavizado angular
    let aimAngle = this._lastAimAngle;
    const aimMag = Math.hypot(this.aimX, this.aimY);
    if (aimMag > 0.15) {
      const targetAngle = Math.atan2(this.aimY, this.aimX);
      // Interpolar ángulo más corto
      let diff = targetAngle - this._lastAimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._lastAimAngle += diff * 0.5; // suavizado
      aimAngle = this._lastAimAngle;
    } else if (tank) {
      // Sin joystick de mira, mantener última dirección (no seguir al chasis)
      aimAngle = this._lastAimAngle;
    }

    const base = {
      seq: (this._seq = (this._seq || 0) + 1),
      throttle: MathUtil.round(throttle, 3),
      turn: MathUtil.round(turn, 3),
      aimAngle: MathUtil.round(aimAngle, 3),
      fire: this.fireHeld,
      special: this.specialQueued,
    };
    this.specialQueued = false;

    if (tank && tank.mods && tank.mods.pride) {
      base.special = false;
      base.ph = this.ph;
      base.pd = this.actions.pd;
      base.pu = this.actions.pu;
      base.aq = this.actions.aq;
      base.aj = this.actions.aj;
      base.af = this.actions.af;
      base.ab = this.ab;
      base.nx = tank ? MathUtil.round(tank.x + Math.cos(aimAngle) * 100) : 0;
      base.ny = tank ? MathUtil.round(tank.y + Math.sin(aimAngle) * 100) : 0;
    }
    if (tank && tank.mods && tank.mods.cruzazul) {
      base.cazBoost = this.cazBoost;
    }
    if (tank && tank.mods && tank.mods.america) {
      base.ameBoost = this.ameBoost;
    }
    if (tank && tank.mods && tank.mods.atlas) {
      base.atlBoost = this.atlBoost;
    }
    if (tank && tank.mods && tank.mods.barca) {
      base.barBoost = this.barBoost;
    }
    if (tank && tank.mods && tank.mods.void01) {
      base.voidBoost = this.voidBoost;
      base.voidNuke = this.actions.vn;
      base.voidAimbotToggle = this.actions.va;
      base.voidTeleport = this.actions.vt;
      if (tank.voidAimbot) {
        let best = null, bestD2 = Infinity;
        for (const t of state.tanks.values()) {
          if (!t.isAlive || t.id === tank.id) continue;
          const d2 = MathUtil.dist2(tank.x, tank.y, t.x, t.y);
          if (d2 < bestD2) { bestD2 = d2; best = t; }
        }
        if (best) {
          const desired = Math.atan2(best.y - tank.y, best.x - tank.x);
          base.aimAngle = MathUtil.round(desired, 3);
          this._lastAimAngle = desired;
          if (state.map.hasLineOfSight(tank.x, tank.y, best.x, best.y)) base.fire = true;
        }
      }
    }
    return base;
  }
}

window.TouchControls = TouchControls;
