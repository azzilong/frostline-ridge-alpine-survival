// Frostline Ridge — keyboard and mouse input.
// Tracks held keys, edge-triggered presses, and the mouse position in canvas
// space. The game loop polls this; menus read the same presses.
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false, down: false };

  function codeOf(e) { return e.code; }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(codeOf(e));
    held.add(codeOf(e));
  });
  window.addEventListener('keyup', (e) => { held.delete(codeOf(e)); });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    mouse.down = true;
    mouse.clicked = true;
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    held,
    mouse,
    isDown(...codes) { return codes.some((c) => held.has(c)); },
    // True once per physical press; consumed by endFrame().
    wasPressed(...codes) { return codes.some((c) => pressed.has(c)); },
    endFrame() { pressed.clear(); mouse.clicked = false; },
  };
}
