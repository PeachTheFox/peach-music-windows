// Pointer reordering for the live queue and collection grids. The gap participates
// in layout, while a lifted copy follows the pointer and neighbors animate around it.
export function installReorderDrag({ handleSelector, itemSelector, key, layout = 'list', tailSelector, scrollSelector, onDrop, onActive, onError }) {
  let drag;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const items = () => [...drag.container.children].filter(el => el.matches(itemSelector) && el !== drag.item);
  function bounds(el) {
    const rect = el.getBoundingClientRect(), transform = getComputedStyle(el).transform;
    const m = transform === 'none' ? null : new DOMMatrixReadOnly(transform);
    return { left: rect.left - (m?.m41 || 0), top: rect.top - (m?.m42 || 0), width: rect.width, height: rect.height };
  }
  function reposition() {
    if (!drag?.active || drag.finishing) return;
    const d = drag;
    d.preview.style.transform = `translate3d(${d.x - d.offsetX}px, ${d.y - d.offsetY}px, 0)`;
    const x = d.x - d.offsetX + d.width / 2, y = d.y - d.offsetY + d.height / 2;
    const others = items();
    const before = others.find(el => {
      const r = bounds(el);
      return layout === 'list' ? y < r.top + r.height / 2 : y < r.top || (y < r.top + r.height && x < r.left + r.width / 2);
    }) || (tailSelector ? d.container.querySelector(tailSelector) : null);
    if (before === d.before) return;
    d.before = before;
    const old = new Map(others.map(el => [el, el.getBoundingClientRect()]));
    others.forEach(el => el.getAnimations().forEach(a => a.cancel()));
    d.container.insertBefore(d.gap, before);
    if (!reduced()) for (const el of others) {
      const now = el.getBoundingClientRect(), previous = old.get(el);
      const dx = previous.left - now.left, dy = previous.top - now.top;
      if (Math.abs(dx) + Math.abs(dy) > .5) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'translate(0,0)' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  function frame() {
    if (!drag?.active || drag.finishing) return;
    const scroll = document.querySelector(scrollSelector), r = scroll.getBoundingClientRect();
    const top = r.top + (scrollSelector === '#main' ? document.querySelector('.topbar').offsetHeight : 0) + 32;
    const bottom = r.bottom - 36;
    const speed = drag.y < top ? -Math.min(16, (top - drag.y) / 4) : drag.y > bottom ? Math.min(16, (drag.y - bottom) / 4) : 0;
    if (speed) { scroll.scrollTop += speed; reposition(); }
    drag.frame = requestAnimationFrame(frame);
  }
  function activate() {
    const d = drag, rect = d.item.getBoundingClientRect();
    d.active = true; onActive(true);
    d.preview = d.item.cloneNode(true); d.preview.classList.add('drag-preview', 'reorder-preview');
    d.preview.style.width = `${rect.width}px`; d.preview.style.height = `${rect.height}px`;
    d.preview.removeAttribute(key); d.preview.removeAttribute('draggable');
    d.preview.setAttribute('aria-hidden', 'true'); d.preview.inert = true;
    d.preview.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    d.gap = document.createElement('div'); d.gap.className = `reorder-gap ${layout === 'grid' ? 'grid-gap' : 'row-gap'}`;
    d.gap.style.height = `${rect.height}px`; d.gap.style.width = `${rect.width}px`;
    d.gap.setAttribute('aria-hidden', 'true');
    d.container.insertBefore(d.gap, d.item); d.item.hidden = true;
    d.before = d.item.nextElementSibling;
    document.body.append(d.preview); document.body.classList.add('reorder-dragging');
    reposition(); frame();
  }
  function cleanup(d) {
    cancelAnimationFrame(d.frame); d.preview?.remove(); d.gap?.remove(); d.item.hidden = false;
    d.container.querySelectorAll(itemSelector).forEach(el => el.getAnimations().forEach(a => a.cancel()));
    if (document.body.hasPointerCapture(d.pointerId)) document.body.releasePointerCapture(d.pointerId);
    document.body.classList.remove('reorder-dragging'); drag = null;
    if (d.active) onActive(false);
  }
  async function finish(cancel = false) {
    if (!drag || drag.finishing) return;
    const d = drag; d.finishing = true; cancelAnimationFrame(d.frame);
    try {
      if (d.active && !cancel) {
        const order = [...d.container.children].filter(el => el === d.gap || (el !== d.item && el.matches(itemSelector))).map(el => el === d.gap ? d.id : el.getAttribute(key));
        const target = d.gap.getBoundingClientRect();
        if (!reduced()) await d.preview.animate([{ transform: d.preview.style.transform }, { transform: `translate3d(${target.left}px,${target.top}px,0)` }], { duration: 140, easing: 'ease-out', fill: 'forwards' }).finished;
        await onDrop(order);
      }
    } catch (error) { onError(error); } finally { cleanup(d); }
  }
  document.addEventListener('pointerdown', event => {
    const handle = event.target.closest(handleSelector);
    if (!handle || event.button !== 0 || drag || document.body.classList.contains('reorder-dragging')) return;
    const item = handle.closest(itemSelector); if (!item) return;
    const rect = item.getBoundingClientRect(); event.preventDefault();
    drag = { item, container: item.parentElement, id: item.getAttribute(key), pointerId: event.pointerId, x: event.clientX, y: event.clientY, originX: event.clientX, originY: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, width: rect.width, height: rect.height, active: false };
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
  window.addEventListener('resize', () => void finish(true));
}
