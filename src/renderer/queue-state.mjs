// Occurrences have independent identities, even when they refer to the same audio.
export class QueueState {
  constructor() { this.entries = []; this.order = []; this.current = null; this.shuffled = false; this.serial = 0; }
  get ids() { const byKey = new Map(this.entries.map(e => [e.key, e.id])); return this.order.map(key => byKey.get(key)); }
  get index() { return this.order.indexOf(this.current); }
  get currentId() { return this.entries.find(e => e.key === this.current)?.id || null; }
  select(index) { if (index >= 0 && index < this.order.length) this.current = this.order[index]; }
  reset(ids, chosenIndex = 0, shuffled = false) {
    this.entries = ids.map(id => ({ key: ++this.serial, id }));
    this.order = this.entries.map(e => e.key); this.current = this.order[chosenIndex] ?? null; this.shuffled = false;
    this.setShuffle(shuffled);
  }
  setShuffle(enabled, random = Math.random) {
    if (enabled === this.shuffled) return;
    this.shuffled = enabled;
    this.order = this.entries.map(e => e.key);
    if (enabled) {
      const rest = this.order.filter(key => key !== this.current);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      this.order = this.current === null ? rest : [this.current, ...rest];
    }
  }
  append(ids, next = false) {
    const added = ids.map(id => ({ key: ++this.serial, id }));
    const at = next ? this.entries.findIndex(e => e.key === this.current) + 1 : this.entries.length;
    this.entries.splice(at, 0, ...added);
    this.order.splice(next ? this.index + 1 : this.order.length, 0, ...added.map(e => e.key));
  }
  reorder(positions) {
    if (positions.length !== this.order.length || new Set(positions).size !== this.order.length || positions.some(i => !Number.isInteger(i) || i < 0 || i >= this.order.length)) throw new Error('The queue changed. Drag the track again.');
    this.order = positions.map(i => this.order[i]);
    if (!this.shuffled) { const byKey = new Map(this.entries.map(e => [e.key, e])); this.entries = this.order.map(key => byKey.get(key)); }
  }
  remove(index) {
    const key = this.order[index]; this.order = this.order.filter(k => k !== key); this.entries = this.entries.filter(e => e.key !== key);
    if (this.current === key) this.current = null;
  }
  clearUpcoming() { const keep = new Set(this.order.slice(0, this.index + 1)); this.entries = this.entries.filter(e => keep.has(e.key)); this.order = this.order.filter(k => keep.has(k)); }
  retain(predicate) { this.entries = this.entries.filter(e => predicate(e.id)); const keys = new Set(this.entries.map(e => e.key)); this.order = this.order.filter(k => keys.has(k)); if (!keys.has(this.current)) this.current = null; }
  serialize() { return { entries: this.entries, order: this.order, current: this.current, shuffled: this.shuffled }; }
  restore(saved, predicate) {
    if (!saved || !Array.isArray(saved.entries) || saved.entries.length > 100000 || !Array.isArray(saved.order) || saved.order.length !== saved.entries.length || typeof saved.shuffled !== 'boolean') return false;
    const keys = new Set();
    for (const e of saved.entries) {
      if (!e || !Number.isSafeInteger(e.key) || e.key < 1 || typeof e.id !== 'string' || !/^[a-f0-9]{64}$/.test(e.id) || keys.has(e.key)) return false;
      keys.add(e.key);
    }
    if (new Set(saved.order).size !== keys.size || saved.order.some(k => !keys.has(k)) || (saved.current !== null && !keys.has(saved.current))) return false;
    if (!saved.shuffled && saved.entries.some((e, i) => e.key !== saved.order[i])) return false;
    this.entries = saved.entries.map(e => ({ key: e.key, id: e.id })); this.order = [...saved.order]; this.current = saved.current; this.shuffled = saved.shuffled;
    this.serial = this.entries.reduce((max, e) => Math.max(max, e.key), 0); this.retain(predicate); return true;
  }
}
