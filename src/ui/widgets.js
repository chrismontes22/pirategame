import { h } from './dom.js';
import { clamp } from '../core/math.js';

// Reusable menu widgets that work with mouse, keyboard and gamepad.
export function slider(label, value, onChange, o = {}) {
  const min = o.min ?? 0, max = o.max ?? 1, step = o.step ?? 0.05;
  const fill = h('div', { class: 'slider-fill' });
  const val = h('span', { class: 'slider-val' });
  const track = h('div', { class: 'slider-track' }, fill);
  const el = h('div', { class: 'slider focusable' }, h('span', { class: 'slider-label' }, label), track, val);
  let v = value;
  const set = (nv, fire = true) => {
    v = clamp(Math.round(nv / step) * step, min, max);
    fill.style.width = ((v - min) / (max - min)) * 100 + '%';
    val.textContent = o.fmt ? o.fmt(v) : Math.round(v * 100) + '%';
    if (fire) onChange(v);
  };
  set(v, false);
  el.addEventListener('nav-adjust', (e) => set(v + e.detail * step));
  const fromPointer = (e) => { const r = track.getBoundingClientRect(); set(min + clamp((e.clientX - r.left) / r.width, 0, 1) * (max - min)); };
  track.addEventListener('pointerdown', (e) => {
    fromPointer(e);
    track.setPointerCapture(e.pointerId);
    const move = (ev) => fromPointer(ev);
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', () => track.removeEventListener('pointermove', move), { once: true });
  });
  return el;
}

export function toggle(label, value, onChange, o = {}) {
  let v = value;
  const state = h('span', { class: 'toggle-state' });
  const el = h('div', { class: 'toggle focusable', role: 'switch' }, h('span', { class: 'toggle-label' }, label), state);
  const render = () => { state.textContent = o.labels ? o.labels[v ? 1 : 0] : v ? 'On' : 'Off'; el.classList.toggle('on', !!v); el.setAttribute('aria-checked', v ? 'true' : 'false'); };
  el.addEventListener('click', () => { if (o.disabled) return; v = !v; render(); onChange(v); });
  if (o.disabled) el.setAttribute('aria-disabled', 'true');
  render();
  return el;
}

export function cycle(label, options, value, onChange) {
  let i = Math.max(0, options.findIndex((x) => x[0] === value));
  const state = h('span', { class: 'toggle-state' });
  const el = h('div', { class: 'toggle focusable' }, h('span', { class: 'toggle-label' }, label), state);
  const render = () => (state.textContent = options[i][1]);
  const step = (d) => { i = (i + d + options.length) % options.length; render(); onChange(options[i][0]); };
  el.addEventListener('click', () => step(1));
  el.classList.add('slider');
  el.addEventListener('nav-adjust', (e) => step(e.detail));
  render();
  return el;
}

export function pips(n, max, cls = '') {
  return h('div', { class: 'pips ' + cls }, Array.from({ length: max }, (_, i) => h('i', { class: i < n ? 'on' : '' })));
}
