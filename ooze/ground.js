// Keeps a painting of the ground a little bigger than the screen, and slides it about under the camera. The ground is
// thousands of small shapes that never move, so painting them afresh for every frame would be most of the work of one.
import { drawGround } from './paint.js';

const SPARE = 0.15; // how far the painting reaches beyond each edge, as a share of the screen's longer side
const STRETCH = 0.015; // how far the zoom may drift before it is painted again, rather than stretched to fit
const STEADY = 0.003; // a zoom changing faster than this from one frame to the next would only outrun the painting

export function createGround(c) {
  const sheet = document.createElement('canvas');
  const g = sheet.getContext('2d', { alpha: false });
  let made = null; // what the sheet shows: { ground, z, x, y }, with z its pixels per world unit and (x, y) its corner
  let before = 0; // the zoom of the last frame

  function paint(ground, z, e, f, scale) {
    const { width, height } = c.canvas;
    const spare = Math.ceil(Math.max(width, height) * SPARE);
    if (sheet.width !== width + spare * 2 || sheet.height !== height + spare * 2) {
      sheet.width = width + spare * 2;
      sheet.height = height + spare * 2;
    }
    const x = (-e - spare) / z;
    const y = (-f - spare) / z;
    g.setTransform(z, 0, 0, z, e + spare, f + spare);
    drawGround(g, ground, { left: x, top: y, right: x + sheet.width / z, bottom: y + sheet.height / z }, scale);
    made = { ground, z, x, y };
  }

  return {
    /**
     * Draws the ground, as drawGround() would. The context is already in world coordinates. `dense` says that the
     * screen's pixels are too small to see one doubled, so that stretching can take the quick way.
     */
    draw(ground, box, scale, dense) {
      const { a: z, e, f } = c.getTransform();
      const steady = Math.abs(z / before - 1) < STEADY;
      before = z;
      const place = () => {
        const k = z / made.z;
        const at = { k, x: made.x * z + e, y: made.y * z + f };
        const covers = at.x <= 0 && at.y <= 0 && at.x + sheet.width * k >= c.canvas.width && at.y + sheet.height * k >= c.canvas.height;
        return covers && Math.abs(k - 1) < STRETCH ? at : null;
      };
      let at = made?.ground === ground ? place() : null;
      if (!at) {
        if (!steady) return drawGround(c, ground, box, scale);
        paint(ground, z, e, f, scale);
        at = place();
      }
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      // At its own size it goes down on whole pixels, which keeps it sharp.
      if (Math.abs(at.k - 1) < 1e-4) c.drawImage(sheet, Math.round(at.x), Math.round(at.y));
      else {
        c.imageSmoothingEnabled = !dense;
        c.drawImage(sheet, at.x, at.y, sheet.width * at.k, sheet.height * at.k);
      }
      c.restore();
    },
    /** The painting is to be made again: the browser may have emptied it. */
    forget() {
      made = null;
    },
  };
}
