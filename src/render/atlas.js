// Shared texture atlas. Every small sprite (creature frames, silhouettes, items, glows, shadows,
// digits) is baked into a few large pages so the GPU can batch consecutive draws instead of
// switching textures for every sprite.
const PAGE = 1024, PAD = 2; // modest pages: re-uploading one after a lazy bake stays cheap
const pages = [];

function newPage() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PAGE;
  const p = { canvas, ctx: canvas.getContext('2d'), x: PAD, y: PAD, rowH: 0 };
  pages.push(p);
  return p;
}

function allocate(w, h) {
  w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
  if (w > PAGE - PAD * 2 || h > PAGE - PAD * 2) throw new Error('atlas entry too large');
  let p = pages[pages.length - 1] || newPage();
  if (p.x + w + PAD > PAGE) { p.x = PAD; p.y += p.rowH + PAD; p.rowH = 0; }
  if (p.y + h + PAD > PAGE) p = newPage();
  const e = { c: p.canvas, x: p.x, y: p.y, w, h, page: p };
  p.x += w + PAD;
  p.rowH = Math.max(p.rowH, h);
  return e;
}

/** Bakes a w×h image: draw(g) paints in local coordinates (0..w, 0..h). */
export const atlasStats = { bakes: 0, pages };
export function bake(w, h, draw) {
  atlasStats.bakes++;
  const e = allocate(w, h);
  const g = e.page.ctx;
  g.save();
  g.beginPath(); g.rect(e.x, e.y, e.w, e.h); g.clip();
  g.translate(e.x, e.y);
  try { draw(g); } catch (err) { console.warn('atlas bake failed', err); }
  g.restore();
  return e;
}

/** Solid-colour copy of an entry's alpha (hit flashes, tints). */
export function bakeSilhouette(src, color) {
  return bake(src.w, src.h, (g) => {
    g.drawImage(src.c, src.x, src.y, src.w, src.h, 0, 0, src.w, src.h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, src.w, src.h);
  });
}

/** drawImage for atlas entries. */
export function blit(ctx, e, dx, dy, dw, dh) {
  ctx.drawImage(e.c, e.x, e.y, e.w, e.h, dx, dy, dw, dh);
}

/** Copies an entry into a standalone canvas (for DOM use). */
export function toCanvas(e, w = e.w, h = e.h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(e.c, e.x, e.y, e.w, e.h, 0, 0, w, h);
  return c;
}
