// Keyboard + mouse input. Keys are tracked as a set; one-shot actions
// (item, pause, confirm) are queued so a tap between frames is never lost.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    const toGame = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    };
    canvas.addEventListener('mousemove', toGame);
    canvas.addEventListener('mousedown', (e) => { toGame(e); this.mouse.down = true; this.mouse.clicked = true; });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }
  down(...names) { return names.some((n) => this.keys.has(n)); }
  justPressed(...names) { return names.some((n) => this.pressed.has(n)); }
  drive() {
    return {
      steer: (this.down('arrowright', 'd') ? 1 : 0) - (this.down('arrowleft', 'a') ? 1 : 0),
      throttle: this.down('arrowup', 'w') ? 1 : 0,
      brake: this.down('arrowdown', 's') ? 1 : 0,
      drift: this.down('shift'),
    };
  }
  endFrame() { this.pressed.clear(); this.mouse.clicked = false; }
}
