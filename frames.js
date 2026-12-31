// How often, and how finely, the games draw. Shared by all of them, so that none works a computer harder than it
// needs to: a fast screen asks for 120 or more pictures a second, and a big one for many millions of pixels in each.

export const FULL = 60; // pictures a second while something is going on
export const CALM = 30; // and while nothing much is: menus, title screens, a board waiting for a move

const MOST_PIXELS = 2560 * 1600; // in one picture

/**
 * Says which of the browser's animation frames to draw. Call the result once in each, with the time the frame was
 * given and the rate wanted; it answers whether this one is due.
 *
 * It takes every frame, or every second, or every third, so that the pictures are always evenly spaced. The rate is
 * therefore met only roughly (144 a second becomes 72), and a screen or device slower than the rate gets every frame.
 */
export function createPacer() {
  let last = null;
  let gap = 1000 / FULL; // milliseconds from one of the browser's frames to the next, smoothed
  let since = Infinity; // frames since the last one that was due
  return (now, rate = FULL) => {
    const passed = now - last;
    // A page coming back from the background says nothing about the screen.
    if (last !== null && passed > 1 && passed < 100) gap += (passed - gap) * 0.1;
    last = now;
    since++;
    // The small allowance is for clocks that waver: 60 a second, halved, must not slip to every frame.
    if (since < Math.floor(1000 / rate / gap + 0.1)) return false;
    since = 0;
    return true;
  };
}

/** Canvas pixels per CSS pixel for a canvas this big: the screen's own, up to 2, or fewer where that would be a great many. */
export function sharpness(width, height, ratio = window.devicePixelRatio || 1) {
  if (ratio <= 1) return ratio;
  return Math.max(1, Math.min(2, ratio, Math.sqrt(MOST_PIXELS / (width * height))));
}
