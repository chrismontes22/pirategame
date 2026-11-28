// Tiny DOM helpers used by the UI layer.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** A focusable, clickable element that works with mouse, keyboard and gamepad navigation. */
export function button(label, onClick, o = {}) {
  return h('div', { class: 'btn focusable ' + (o.class || ''), role: 'button', 'aria-disabled': o.disabled ? 'true' : null, 'data-autofocus': o.autofocus ? '1' : null, onClick: (e) => { if (!o.disabled) onClick(e); } }, label);
}

export function img(src, cls = '', alt = '') { return h('img', { src, class: cls, alt, draggable: 'false' }); }

export function clear(el) { while (el.firstChild) el.firstChild.remove(); return el; }
