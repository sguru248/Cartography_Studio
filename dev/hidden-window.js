// Test pages only. A hidden window pauses requestAnimationFrame and stalls img.decode(),
// so both are replaced with versions that keep working in the background.
window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 16);
window.cancelAnimationFrame = id => clearTimeout(id);
HTMLImageElement.prototype.decode = function () {
  return this.complete && this.naturalWidth ? Promise.resolve() : new Promise((ok, no) => { this.addEventListener('load', () => ok(), { once: true }); this.addEventListener('error', () => no(new Error('image')), { once: true }); });
};
window.__test = true;
