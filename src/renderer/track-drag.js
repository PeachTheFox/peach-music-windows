// Pointer-driven track reordering. A real row-sized gap participates in layout;
// the lifted row follows the pointer while neighbors animate to their new positions.
export function installTrackDrag({ onDrop, onActive }) {
  let drag = null;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const siblings = () => [...drag.table.querySelectorAll('.track-row')].filter(row => row !== drag.row);
  function layoutTop(row) {
    const rect = row.getBoundingClientRect();
    const transform = getComputedStyle(row).transform;
    return rect.top - (transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42);
  }
  function reposition() {
    if (!drag?.active || drag.finishing) return;
    const { preview, gap, x, y, offsetX, offsetY } = drag;
    preview.style.transform = `translate3d(${x - offsetX}px, ${y - offsetY}px, 0)`;
    const rows = siblings();
    const before = rows.find(row => y < layoutTop(row) + row.offsetHeight / 2) || null;
    // Only change the gap when the insertion index changes; it never highlights a row.
    if (before === drag.before) return;
    drag.before = before;
    const previous = new Map(rows.map(row => [row, row.getBoundingClientRect().top]));
    rows.forEach(row => row.getAnimations().forEach(animation => animation.cancel()));
    drag.table.insertBefore(gap, before);
    if (!reduced()) for (const row of rows) {
      const delta = previous.get(row) - row.getBoundingClientRect().top;
      if (Math.abs(delta) > 0.5) row.animate([{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  function frame() {
    if (!drag?.active || drag.finishing) return;
    const main = document.querySelector('#main');
    const bounds = main.getBoundingClientRect();
    const top = document.querySelector('.topbar').getBoundingClientRect().bottom + 38;
    const bottom = bounds.bottom - 45;
    const speed = drag.y < top ? -Math.min(16, (top - drag.y) / 4) : drag.y > bottom ? Math.min(16, (drag.y - bottom) / 4) : 0;
    if (speed) { main.scrollTop += speed; reposition(); }
    drag.frame = requestAnimationFrame(frame);
  }
  function activate() {
    const rect = drag.row.getBoundingClientRect();
    drag.active = true;
    drag.preview = drag.row.cloneNode(true);
    drag.preview.classList.add('drag-preview');
    drag.preview.removeAttribute('data-track');
    drag.preview.removeAttribute('data-reorder');
    drag.preview.setAttribute('aria-hidden', 'true');
    drag.preview.style.width = `${rect.width}px`;
    drag.preview.style.height = `${rect.height}px`;
    drag.preview.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    drag.preview.querySelectorAll('button,input').forEach(el => { el.tabIndex = -1; });
    drag.gap = document.createElement('div');
    drag.gap.className = 'track-drop-slot';
    drag.gap.style.height = `${rect.height}px`;
    drag.gap.setAttribute('aria-hidden', 'true');
    drag.table.insertBefore(drag.gap, drag.row);
    drag.row.hidden = true;
    drag.before = siblings().find(row => row.compareDocumentPosition(drag.row) & Node.DOCUMENT_POSITION_PRECEDING) || null;
    document.body.append(drag.preview);
    document.body.classList.add('track-dragging');
    reposition();
    frame();
  }
  function cleanup(d) {
    cancelAnimationFrame(d.frame);
    d.preview?.remove(); d.gap?.remove(); d.row.hidden = false;
    d.table.querySelectorAll('.track-row').forEach(row => row.getAnimations().forEach(animation => animation.cancel()));
    document.body.classList.remove('track-dragging');
    if (document.body.hasPointerCapture(d.pointerId)) document.body.releasePointerCapture(d.pointerId);
    drag = null;
    onActive(false);
  }
  async function finish(cancel = false) {
    if (!drag || drag.finishing) return;
    const d = drag;
    if (!d.active) { cleanup(d); return; }
    d.finishing = true; cancelAnimationFrame(d.frame);
    try {
      if (!cancel) {
        const ids = [...d.table.children].filter(el => el === d.gap || (el.classList.contains('track-row') && el !== d.row)).map(el => el === d.gap ? d.id : el.dataset.track);
        const target = d.gap.getBoundingClientRect();
        if (!reduced()) await d.preview.animate([{ transform: d.preview.style.transform }, { transform: `translate3d(${target.left}px, ${target.top}px, 0)` }], { duration: 140, easing: 'ease-out', fill: 'forwards' }).finished;
        await onDrop(ids);
      }
    } finally { cleanup(d); }
  }
  document.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.drag-handle');
    if (!handle || event.button !== 0 || drag) return;
    const row = handle.closest('[data-reorder]'); if (!row) return;
    const rect = row.getBoundingClientRect();
    event.preventDefault();
    drag = { row, table: row.parentElement, id: row.dataset.track, pointerId: event.pointerId, originX: event.clientX, originY: event.clientY, x: event.clientX, y: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, active: false };
    // Freeze list rendering from pointer-down, including the activation threshold.
    onActive(true);
    document.body.setPointerCapture(event.pointerId);
  });
  document.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId || drag.finishing) return;
    drag.x = event.clientX; drag.y = event.clientY;
    if (!drag.active && Math.hypot(drag.x - drag.originX, drag.y - drag.originY) >= 5) activate();
    if (drag.active) { event.preventDefault(); reposition(); }
  });
  document.addEventListener('pointerup', event => { if (drag && event.pointerId === drag.pointerId) void finish(); });
  document.addEventListener('pointercancel', () => void finish(true));
  document.addEventListener('keydown', event => { if (drag && event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); void finish(true); } }, true);
  window.addEventListener('blur', () => void finish(true));
}
