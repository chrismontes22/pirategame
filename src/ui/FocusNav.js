// Spatial focus navigation for keyboard / gamepad over the active screen's .focusable elements.
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export class FocusNav {
  constructor(ui) {
    this.ui = ui;
    this.root = null;
    this.current = null;
  }

  setRoot(root) {
    this.root = root;
    this.current = null;
    if (!root) return;
    root.addEventListener('mouseover', (e) => {
      const el = e.target.closest?.('.focusable');
      if (el && root.contains(el) && el !== this.current) this.focus(el, false, true);
    });
    requestAnimationFrame(() => { if (this.root === root && !this.current) this.focus(this.initial(), false); });
  }

  items() {
    if (!this.root) return [];
    return [...this.root.querySelectorAll('.focusable')].filter((el) => el.offsetParent !== null && el.getAttribute('aria-disabled') !== 'true' && !el.closest('.hidden'));
  }

  initial() {
    const list = this.items();
    return list.find((el) => el.dataset.autofocus) || list[0] || null;
  }

  focus(el, scroll = true, fromMouse = false) {
    if (!el) return;
    if (this.current) this.current.classList.remove('is-focused');
    this.current = el;
    el.classList.add('is-focused');
    if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (!fromMouse || this.ui.game.input.device === 'mouse') this.ui.game.audio.play('uiHover', { volume: 0.5 });
    el.dispatchEvent(new CustomEvent('nav-focus', { bubbles: true }));
  }

  move(dir) {
    const list = this.items();
    if (!list.length) return;
    if (!this.current || !list.includes(this.current)) { this.focus(this.initial()); return; }
    const [dx, dy] = DIRS[dir];
    const a = this.current.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of list) {
      if (el === this.current) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const px = bx - ax, py = by - ay;
      const primary = px * dx + py * dy;
      if (primary <= 2) continue;
      const secondary = Math.abs(px * dy) + Math.abs(py * dx);
      const score = primary + secondary * 2.2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) this.focus(best);
    else if (this.current.classList.contains('slider')) this.current.dispatchEvent(new CustomEvent('nav-adjust', { detail: dx }));
  }

  handle(ev, screen) {
    if (ev.type in DIRS) {
      if (this.current && this.current.classList.contains('slider') && (ev.type === 'left' || ev.type === 'right')) {
        this.current.dispatchEvent(new CustomEvent('nav-adjust', { detail: ev.type === 'left' ? -1 : 1 }));
        return;
      }
      if (screen?.onDir?.(ev.type)) return;
      this.move(ev.type);
    } else if (ev.type === 'confirm') {
      if (screen?.onConfirm?.()) return;
      if (this.current && this.items().includes(this.current)) { this.ui.game.audio.play('uiClick'); this.current.click(); }
    } else if (ev.type === 'back') {
      if (screen?.onBack) { this.ui.game.audio.play('uiBack'); screen.onBack(); }
    } else if (ev.type === 'start') {
      screen?.onStart?.();
    } else if (ev.type === 'tabPrev' || ev.type === 'tabNext') {
      screen?.onTab?.(ev.type === 'tabPrev' ? -1 : 1);
    } else if (ev.type === 'alt1' || ev.type === 'alt2') {
      screen?.onAlt?.(ev.type === 'alt1' ? 1 : 2);
    } else if (ev.type === 'key') {
      screen?.onKey?.(ev.code);
    }
  }
}
