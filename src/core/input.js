// Unified input: keyboard, mouse and gamepad.
// Gameplay reads continuous vectors (move / aim) and buffered actions (dash, ability, pause).
// Menus read a queue of navigation events (up/down/left/right/confirm/back/...).

const GP = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DEADZONE = 0.2;
const BUFFER_MS = 180;

const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, left: false, right: false, lastMove: -1e9, lastDown: -1e9 };
    this.device = 'keyboard';          // last device used: keyboard | mouse | gamepad
    this.buffer = new Map();           // action -> timestamp
    this.menuEvents = [];
    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };
    this.gpPrev = [];
    this.gpConnected = false;
    this.stickNav = { dir: null, next: 0 };
    this.settings = { mouseAim: true, mouseMove: true, vibration: true };
    this.onActivity = null;            // called on any user input (used to unlock audio)
    this.onDeviceChange = null;
    this._bind();
  }

  _setDevice(d) {
    if (this.device !== d) { this.device = d; this.onDeviceChange?.(d); }
    this.onActivity?.();
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      this._setDevice('keyboard');
      this.keys.add(e.code);
      const dir = KEY_DIRS[e.code];
      if (dir) this.menuEvents.push({ type: dir });
      if (e.repeat) return;
      switch (e.code) {
        case 'ShiftLeft': case 'ShiftRight': case 'KeyK': this.press('dash'); break;
        case 'Space': case 'KeyE': case 'KeyJ': this.press('ability'); break;
        case 'Escape': case 'KeyP': this.press('pause'); break;
        case 'Tab': this.press('stats'); break;
      }
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') this.menuEvents.push({ type: 'confirm' });
      if (e.code === 'Escape' || e.code === 'Backspace') this.menuEvents.push({ type: 'back' });
      if (e.code === 'KeyQ' || e.code === 'PageUp') this.menuEvents.push({ type: 'tabPrev' });
      if (e.code === 'KeyE' || e.code === 'PageDown') this.menuEvents.push({ type: 'tabNext' });
      this.menuEvents.push({ type: 'key', code: e.code });
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = false; });

    window.addEventListener('mousemove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const nx = e.clientX - r.left, ny = e.clientY - r.top;
      if (Math.abs(nx - this.mouse.x) + Math.abs(ny - this.mouse.y) > 2) {
        this.mouse.lastMove = performance.now();
        if (this.device !== 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this._setDevice('mouse');
      }
      this.mouse.x = nx; this.mouse.y = ny;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      this._setDevice('mouse');
      this.mouse.lastDown = performance.now();
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) { this.mouse.right = true; this.press('dash'); }
      if (e.button === 1) { e.preventDefault(); this.press('ability'); }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    window.addEventListener('pointerdown', () => this.onActivity?.());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('gamepadconnected', () => { this.gpConnected = true; });
    window.addEventListener('gamepaddisconnected', () => { this.gpConnected = false; this.leftStick.x = this.leftStick.y = 0; this.rightStick.x = this.rightStick.y = 0; });
  }

  press(action) { this.buffer.set(action, performance.now()); }

  /** True (once) if the action was pressed recently. */
  consume(action) {
    const t = this.buffer.get(action);
    if (t === undefined) return false;
    this.buffer.delete(action);
    return performance.now() - t <= BUFFER_MS;
  }

  clearActions() { this.buffer.clear(); }
  clearMenuEvents() { this.menuEvents.length = 0; }
  drainMenuEvents() { const ev = this.menuEvents; this.menuEvents = []; return ev; }

  /** Polls gamepads; call once per rendered frame. */
  update(now = performance.now()) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    this.gamepad = gp;
    if (!gp) { this.leftStick.x = this.leftStick.y = this.rightStick.x = this.rightStick.y = 0; return; }

    const btn = gp.buttons.map((b) => b.pressed || b.value > 0.5);
    const prev = this.gpPrev;
    const pressed = (i) => btn[i] && !prev[i];
    this.gpPrev = btn;

    this.leftStick = this._stick(gp.axes[0] || 0, gp.axes[1] || 0);
    this.rightStick = this._stick(gp.axes[2] || 0, gp.axes[3] || 0);

    let any = btn.some((b, i) => b && !prev[i]) || Math.hypot(this.leftStick.x, this.leftStick.y) > 0.3 || Math.hypot(this.rightStick.x, this.rightStick.y) > 0.3;
    if (any) this._setDevice('gamepad');

    if (pressed(GP.A)) { this.press('dash'); this.menuEvents.push({ type: 'confirm' }); }
    if (pressed(GP.LB)) { this.press('dash'); this.menuEvents.push({ type: 'tabPrev' }); }
    if (pressed(GP.RB) || pressed(GP.RT) || pressed(GP.Y)) this.press('ability');
    if (pressed(GP.RB)) this.menuEvents.push({ type: 'tabNext' });
    if (pressed(GP.X)) { this.press('ability'); this.menuEvents.push({ type: 'alt1' }); }
    if (pressed(GP.Y)) this.menuEvents.push({ type: 'alt2' });
    if (pressed(GP.B)) this.menuEvents.push({ type: 'back' });
    if (pressed(GP.START)) { this.press('pause'); this.menuEvents.push({ type: 'start' }); }
    if (pressed(GP.BACK)) this.press('stats');
    if (pressed(GP.UP)) this.menuEvents.push({ type: 'up' });
    if (pressed(GP.DOWN)) this.menuEvents.push({ type: 'down' });
    if (pressed(GP.LEFT)) this.menuEvents.push({ type: 'left' });
    if (pressed(GP.RIGHT)) this.menuEvents.push({ type: 'right' });

    // Left stick also navigates menus, with key-repeat behaviour.
    const { x, y } = this.leftStick;
    let dir = null;
    if (Math.hypot(x, y) > 0.6) dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    if (dir !== this.stickNav.dir) {
      this.stickNav.dir = dir;
      if (dir) { this.menuEvents.push({ type: dir, stick: true }); this.stickNav.next = now + 380; }
    } else if (dir && now >= this.stickNav.next) {
      this.menuEvents.push({ type: dir, stick: true });
      this.stickNav.next = now + 110;
    }
  }

  _stick(x, y) {
    const m = Math.hypot(x, y);
    if (m < DEADZONE) return { x: 0, y: 0 };
    const scaled = Math.min(1, (m - DEADZONE) / (1 - DEADZONE - 0.08));
    return { x: (x / m) * scaled, y: (y / m) * scaled };
  }

  /** Movement vector (length <= 1). px/py: player position in CSS pixels (for mouse movement). */
  getMove(px, py) {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
    if (this.leftStick.x || this.leftStick.y) return { ...this.leftStick };
    if (this.settings.mouseMove && this.mouse.left) {
      const dx = this.mouse.x - px, dy = this.mouse.y - py, d = Math.hypot(dx, dy);
      if (d > 10) { const s = Math.min(1, (d - 10) / 50); return { x: (dx / d) * s, y: (dy / d) * s }; }
    }
    return { x: 0, y: 0 };
  }

  /** Aim direction (unit vector) or null when the player isn't actively aiming. */
  getAim(px, py) {
    const rs = this.rightStick;
    if (Math.hypot(rs.x, rs.y) > 0.35) { const l = Math.hypot(rs.x, rs.y); return { x: rs.x / l, y: rs.y / l }; }
    if (this.settings.mouseAim && this.device !== 'gamepad') {
      const recent = performance.now() - Math.max(this.mouse.lastMove, this.mouse.lastDown) < 4000;
      if (recent || this.mouse.left) {
        const dx = this.mouse.x - px, dy = this.mouse.y - py, d = Math.hypot(dx, dy);
        if (d > 6) return { x: dx / d, y: dy / d };
      }
    }
    return null;
  }

  rumble(strong = 0.5, weak = 0.5, ms = 120) {
    if (!this.settings.vibration) return;
    const act = this.gamepad?.vibrationActuator;
    if (act?.playEffect) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }

  /** Human-readable prompt for an action on the current device. */
  prompt(action) {
    const gp = this.device === 'gamepad';
    const map = gp
      ? { dash: 'A', ability: 'RB', pause: 'START', confirm: 'A', back: 'B', reroll: 'X', skip: 'Y' }
      : { dash: this.device === 'mouse' ? 'RMB' : 'SHIFT', ability: this.device === 'mouse' ? 'SPACE' : 'SPACE', pause: 'ESC', confirm: 'ENTER', back: 'ESC', reroll: 'R', skip: 'F' };
    return map[action] || '?';
  }
}
