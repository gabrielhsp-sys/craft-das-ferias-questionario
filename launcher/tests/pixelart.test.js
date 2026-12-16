const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const pixel = require('../src/renderer/pixelart.js');

function fakeCanvas(width, height) {
  const rects = [];
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: '',
    clearRect() {},
    fillRect(x, y, w, h) {
      rects.push([x, y, w, h]);
    },
    createLinearGradient() {
      return { addColorStop() {} };
    }
  };
  return { width, height, rects, getContext: () => ctx };
}

describe('pixelart.drawScene com tempo contínuo', () => {
  for (const scene of ['vila', 'caverna', 'portal']) {
    it(`${scene}: frames fracionados desenham em pixels inteiros e sem erro`, () => {
      for (const frame of [0, 0.37, 1.5, 12.25, 999.9]) {
        const canvas = fakeCanvas(320, 180);
        pixel.drawScene(canvas, scene, frame);
        assert.ok(canvas.rects.length > 20, 'a cena deve desenhar algo');
        for (const r of canvas.rects) {
          assert.ok(r.every(Number.isInteger), `retângulo não inteiro: ${r}`);
        }
      }
    });
  }

  it('o movimento entre dois frames próximos é pequeno (sem saltos)', () => {
    const a = fakeCanvas(320, 180);
    const b = fakeCanvas(320, 180);
    pixel.drawScene(a, 'portal', 10);
    pixel.drawScene(b, 'portal', 10.2);
    assert.equal(a.rects.length, b.rects.length);
    let maxShift = 0;
    for (let i = 0; i < a.rects.length; i++) {
      maxShift = Math.max(maxShift, Math.abs(a.rects[i][1] - b.rects[i][1]));
    }
    assert.ok(maxShift <= 2, `deslocamento vertical máximo ${maxShift}px`);
  });
});
