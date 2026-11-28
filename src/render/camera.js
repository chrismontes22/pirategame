import { CONFIG } from '../config.js';
import { clamp, damp } from '../core/math.js';

// Follows the player smoothly, provides trauma-based screen shake and coordinate conversion.
export class Camera {
  constructor() {
    this.x = 0; this.y = 0;
    this.zoom = 1;
    this.cssW = 1280; this.cssH = 720;
    this.viewW = 1280; this.viewH = 720;
    this.trauma = 0; this.shakeX = 0; this.shakeY = 0;
    this.kickX = 0; this.kickY = 0;
    this.shakeScale = 1;
    this.zoomPunch = 0;
    this.t = 0;
  }

  setViewport(cssW, cssH) {
    this.cssW = cssW; this.cssH = cssH;
    let zoom = cssH / CONFIG.VIEW_HEIGHT;
    if (cssW / zoom < 960) zoom = cssW / 960; // portrait / narrow windows still see enough
    this.baseZoom = clamp(zoom, 0.45, 3);
    this.zoom = this.baseZoom;
    this._updateView();
  }

  _updateView() {
    this.viewW = this.cssW / this.zoom;
    this.viewH = this.cssH / this.zoom;
  }

  snap(x, y) { this.x = x; this.y = y; }

  follow(x, y, dt, leadX = 0, leadY = 0) {
    const tx = x + leadX, ty = y + leadY;
    if (Math.abs(tx - this.x) + Math.abs(ty - this.y) > 1500) this.snap(tx, ty);
    this.x = damp(this.x, tx, 7, dt);
    this.y = damp(this.y, ty, 7, dt);
  }

  shake(amount) { this.trauma = Math.min(1, this.trauma + amount * this.shakeScale); }

  kick(dx, dy) { this.kickX += dx * this.shakeScale; this.kickY += dy * this.shakeScale; }

  punchZoom(amount) { this.zoomPunch = Math.max(this.zoomPunch, amount); }

  update(dt) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma * 16;
    const t = this.t * 40;
    this.shakeX = s * (Math.sin(t * 1.13) + Math.sin(t * 2.71 + 1.3) * 0.5) / 1.5 + this.kickX;
    this.shakeY = s * (Math.sin(t * 1.37 + 4.1) + Math.sin(t * 2.29 + 0.7) * 0.5) / 1.5 + this.kickY;
    this.kickX = damp(this.kickX, 0, 14, dt);
    this.kickY = damp(this.kickY, 0, 14, dt);
    this.zoomPunch = damp(this.zoomPunch, 0, 6, dt);
    this.zoom = this.baseZoom * (1 + this.zoomPunch);
    this._updateView();
  }

  get left() { return this.x - this.viewW / 2; }
  get right() { return this.x + this.viewW / 2; }
  get top() { return this.y - this.viewH / 2; }
  get bottom() { return this.y + this.viewH / 2; }

  inView(x, y, margin = 0) {
    return x > this.left - margin && x < this.right + margin && y > this.top - margin && y < this.bottom + margin;
  }

  worldToScreen(wx, wy) {
    return { x: (wx - this.x - this.shakeX) * this.zoom + this.cssW / 2, y: (wy - this.y - this.shakeY) * this.zoom + this.cssH / 2 };
  }

  screenToWorld(sx, sy) {
    return { x: (sx - this.cssW / 2) / this.zoom + this.x + this.shakeX, y: (sy - this.cssH / 2) / this.zoom + this.y + this.shakeY };
  }
}
