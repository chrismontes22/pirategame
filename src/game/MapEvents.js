import { blit } from '../render/atlas.js';
import { TAU, rand, pick, clamp } from '../core/math.js';
import { glowSprite } from '../render/glow.js';

// Random map events that keep each run fresh: shrines, buried treasure, cannon barrages,
// volcanic eruptions, the Gilded Crab and the Blood Moon.
const SHRINES = [
  { id: 'fury', name: 'Shrine of Fury', desc: '+50% Might for 30s', color: '#ff5a4a', apply: (w) => w.player.addBuff('fury', { might: 0.5 }, 30, 'Fury', 'might') },
  { id: 'haste', name: 'Shrine of Winds', desc: '+35% Speed and -20% Cooldown for 30s', color: '#7ad8ff', apply: (w) => w.player.addBuff('haste', { moveSpeed: 0.35, cooldown: -0.2 }, 30, 'Haste', 'boots') },
  { id: 'fortune', name: 'Shrine of Fortune', desc: 'Doubled gold for 30s and a shower of coins', color: '#ffd24a', apply: (w, s) => { w.player.addBuff('fortune', { greed: 1 }, 30, 'Fortune', 'greed'); for (let i = 0; i < 18; i++) w.addPickup('coin', s.x, s.y, 2, { burst: rand(80, 260) }); } },
  { id: 'vigor', name: 'Shrine of Vigor', desc: 'Full heal and +3 HP/s for 20s', color: '#7dff8a', apply: (w) => { w.player.heal(w.player.stats.maxHp); w.player.addBuff('vigor', { recovery: 3 }, 20, 'Vigor', 'regen'); } },
  { id: 'magnetism', name: 'Shrine of the Lodestone', desc: 'Pulls every gem on the island to you', color: '#c88aff', apply: (w) => w.magnetAll() },
  { id: 'fervor', name: 'Shrine of Fervor', desc: 'Fully charges your ability', color: '#ffe27a', apply: (w) => w.player.gainCharge(999) },
];

class Shrine {
  constructor(w, x, y) {
    this.w = w; this.x = x; this.y = y;
    this.kind = pick(SHRINES);
    this.progress = 0; this.life = 50; this.t = 0; this.dead = false; this.used = false;
    this.radius = 46; this.icon = 'shrine';
  }
  update(dt) {
    this.t += dt; this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    const p = this.w.player;
    const inside = Math.hypot(p.x - this.x, p.y - this.y) < this.radius;
    this.progress = clamp(this.progress + (inside ? dt / 1.4 : -dt), 0, 1);
    if (this.progress >= 1) {
      this.dead = true;
      this.kind.apply(this.w, this);
      this.w.banner(this.kind.name, this.kind.desc, 'shrine');
      this.w.audio.play('shrine');
      this.w.fx.levelUp(this.x, this.y);
      this.w.stats.shrines++;
    }
  }
  draw(ctx) {
    const { x, y } = this;
    // worn ring of flagstones around the stone
    ctx.fillStyle = 'rgba(12,10,9,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y + 4, this.radius + 4, (this.radius + 4) * 0.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(150,145,130,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.ellipse(x, y + 4, this.radius, this.radius * 0.5, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    if (this.progress > 0) {
      ctx.strokeStyle = this.kind.color; ctx.globalAlpha = 0.85; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y + 4, this.radius, this.radius * 0.5, 0, -Math.PI / 2, -Math.PI / 2 + this.progress * TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // weathered standing stone
    ctx.fillStyle = 'rgba(8,6,6,0.45)';
    ctx.beginPath(); ctx.ellipse(x + 6, y + 6, 18, 6, 0, 0, TAU); ctx.fill();
    const g = ctx.createLinearGradient(x - 11, 0, x + 11, 0);
    g.addColorStop(0, '#77746c'); g.addColorStop(0.5, '#56534d'); g.addColorStop(1, '#2c2a27');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x - 11, y + 5); ctx.lineTo(x - 9, y - 30); ctx.quadraticCurveTo(x - 4, y - 41, x + 3, y - 39); ctx.lineTo(x + 9, y - 31); ctx.lineTo(x + 11, y + 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(70,92,52,0.55)';
    ctx.beginPath(); ctx.ellipse(x - 4, y + 1, 7, 3, 0.2, 0, TAU); ctx.fill();
    // carved rune (lit by the emissive pass)
    ctx.strokeStyle = 'rgba(20,16,14,0.8)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y - 30); ctx.lineTo(x, y - 12); ctx.moveTo(x - 5, y - 25); ctx.lineTo(x + 5, y - 19); ctx.moveTo(x + 5, y - 25); ctx.lineTo(x - 5, y - 19); ctx.stroke();
  }
  drawEmissive(ctx) {
    const f = 0.8 + Math.sin(this.t * 4) * 0.2;
    ctx.globalAlpha = 0.55 + this.progress * 0.4;
    blit(ctx, glowSprite(this.kind.color), this.x - 12 * f, this.y - 21 - 12 * f, 24 * f, 24 * f);
    ctx.globalAlpha = 0.16 * f + this.progress * 0.2;
    blit(ctx, glowSprite(this.kind.color), this.x - 60, this.y - 52, 120, 100);
    ctx.globalAlpha = 1;
  }
  addLights(l) { l.add(this.x, this.y - 30, 200, this.kind.color, 0.8); }
}

class DigSite {
  constructor(w, x, y) {
    this.w = w; this.x = x; this.y = y;
    this.progress = 0; this.life = 60; this.t = 0; this.dead = false;
    this.radius = 34; this.icon = 'map';
  }
  update(dt) {
    this.t += dt; this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    const p = this.w.player;
    const inside = Math.hypot(p.x - this.x, p.y - this.y) < this.radius;
    if (inside) {
      this.progress += dt / 2.2;
      if (Math.random() < dt * 10) { this.w.fx.dust(this.x + rand(-10, 10), this.y, 2); }
      if (Math.random() < dt * 4) this.w.audio.play('dig', { volume: 0.5 });
    } else this.progress = Math.max(0, this.progress - dt * 0.5);
    if (this.progress >= 1) {
      this.dead = true;
      this.w.addPickup('chest', this.x, this.y, 1, { burst: 0, data: { source: 'treasure' } });
      for (let i = 0; i < 12; i++) this.w.addPickup('coin', this.x, this.y, 3, { burst: rand(80, 220) });
      this.w.banner('Treasure unearthed!', 'X marks the spot', 'shrine');
      this.w.audio.play('chestOpen');
      this.w.fx.explosion(this.x, this.y, 50, ['#ffe27a', '#d8b070', '#8a6a3a'], { noDecal: true });
      this.w.stats.treasures++;
    }
  }
  draw(ctx) {
    const { x, y } = this;
    // disturbed earth with an X scratched and daubed into it
    ctx.fillStyle = 'rgba(40,30,22,0.45)';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 24, 11, 0, 0, TAU); ctx.fill();
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 13, y - 8); ctx.lineTo(x + 13, y + 8); ctx.moveTo(x + 13, y - 8); ctx.lineTo(x - 13, y + 8);
    ctx.strokeStyle = 'rgba(20,14,10,0.7)'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = '#7a2a22'; ctx.lineWidth = 3.4; ctx.stroke();
    if (this.progress > 0) {
      ctx.strokeStyle = '#e0c27a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y, this.radius, this.radius * 0.6, 0, -Math.PI / 2, -Math.PI / 2 + this.progress * TAU); ctx.stroke();
    }
  }
  drawEmissive(ctx) {
    ctx.globalAlpha = 0.35 + Math.sin(this.t * 3) * 0.15;
    blit(ctx, glowSprite('#ffd24a'), this.x - 40, this.y - 30, 80, 60);
    ctx.globalAlpha = 1;
  }
  addLights(l) { l.add(this.x, this.y, 120, '#ffd24a', 0.6); }
}

export class MapEvents {
  constructor(world, stage) {
    this.w = world;
    this.stage = stage;
    this.timer = rand(40, 55);
    this.last = null;
    this.objects = [];
    this.bloodMoon = 0;
  }

  update(dt) {
    const w = this.w;
    this.timer -= dt;
    if (this.timer <= 0 && !w.boss) {
      this.timer = rand(42, 68);
      let ev = pick(this.stage.randomEvents);
      if (ev === this.last) ev = pick(this.stage.randomEvents);
      this.last = ev;
      this.trigger(ev);
    }
    for (const o of this.objects) o.update(dt);
    this.objects = this.objects.filter((o) => !o.dead);
    if (this.bloodMoon > 0) {
      this.bloodMoon -= dt;
      if (this.bloodMoon <= 0) { w.enemySpeedMult = 1; w.spawnRateMult = 1; w.xpEventMult = 1; w.banner('The Blood Moon sets', '', 'info'); }
    }
  }

  spot(min, max) {
    const p = this.w.player, T = this.w.terrain;
    let s = null;
    for (let i = 0; i < 12; i++) {
      const a = rand(TAU), d = rand(min, max);
      s = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      if (T.validSpot(s.x, s.y, 48, 'walk')) return s;
    }
    return T.findOpen(s.x, s.y, 48, 'walk', 600);
  }

  trigger(ev) {
    const w = this.w;
    switch (ev) {
      case 'shrine': { const s = this.spot(380, 560); this.objects.push(new Shrine(w, s.x, s.y)); w.banner('A shrine has awakened', 'Stand in its circle to receive a blessing', 'shrine'); w.audio.play('shrine', { volume: 0.5 }); break; }
      case 'treasure': { const s = this.spot(420, 650); this.objects.push(new DigSite(w, s.x, s.y)); w.banner('Buried treasure!', 'Follow the marker and dig at the X', 'shrine'); w.audio.play('dig'); break; }
      case 'goldenCrab': {
        const s = this.spot(380, 480);
        const e = w.spawnEnemy('goldcrab', s.x, s.y, { lifetime: 20, hpScale: w.spawner.hpScale() * 0.6 });
        if (e) { e.goldCrab = true; e.noRelocate = true; }
        w.banner('A Gilded Crab appeared!', 'Catch it before it escapes', 'shrine');
        w.audio.play('gold', { pitch: 0.8 });
        break;
      }
      case 'barrage':
      case 'eruption': {
        const volcanic = ev === 'eruption';
        w.banner(volcanic ? 'The ground trembles!' : 'Cannon fire incoming!', volcanic ? 'Molten rock rains from the sky' : 'A ghost ship opens fire — watch the markers', 'warn');
        w.audio.play('warning');
        for (let i = 0; i < 22; i++) {
          w.schedule(0.4 + i * 0.2, () => {
            const p = w.player, a = rand(TAU), d = i % 4 === 0 ? rand(0, 50) : rand(50, 380);
            const x = p.x + Math.cos(a) * d + p.vx * 0.5, y = p.y + Math.sin(a) * d + p.vy * 0.5;
            w.hazards.telegraphCircle(x, y, 62, 1.15, (h) => {
              w.explode(h.x, h.y, 62, 240 * w.spawner.stage.hpMult, null, { palette: volcanic ? ['#ffd27a', '#ff6a1a', '#5a2a1a'] : ['#fff2b0', '#ffb04a', '#ff5a1a'], shake: 0.14, sound: volcanic ? 'explosion' : 'cannon', volume: 0.5 });
              if (Math.hypot(w.player.x - h.x, w.player.y - h.y) < 62 + w.player.radius) w.damagePlayer(14 * w.spawner.damageScale(), h);
              if (volcanic && Math.random() < 0.4) w.hazards.pool(h.x, h.y, 40, 4, 10 * w.spawner.damageScale());
            }, { color: volcanic ? '#ff6a1a' : '#ff3a3a' });
          });
        }
        break;
      }
      case 'bloodMoon': {
        this.bloodMoon = 40;
        w.enemySpeedMult = 1.25; w.spawnRateMult = 1.5; w.xpEventMult = 2;
        w.banner('BLOOD MOON', 'Enemies are frenzied — but XP is doubled', 'danger');
        w.audio.play('bossRoar', { pitch: 0.7, volume: 0.6 });
        break;
      }
    }
  }

  draw(ctx) { for (const o of this.objects) o.draw(ctx); }
  drawEmissive(ctx) { for (const o of this.objects) o.drawEmissive(ctx); }
  addLights(l) { for (const o of this.objects) o.addLights(l); }
}
