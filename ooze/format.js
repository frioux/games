// How sizes and times are written.

const tenth = (n, unit) => (Math.floor(n / unit) / 10).toFixed(1);

// Diameter in millimetres is the radius in world units.
export function length(r) {
  if (r < 10) return `${Math.floor(r * 10 + 1e-6) / 10} mm`;
  if (r < 1000) return `${r < 100 ? Math.floor(r) / 10 : Math.floor(r / 10)} cm`;
  if (r < 1e5) return `${tenth(r, 100)} m`;
  if (r < 1e6) return `${Math.floor(r / 1000)} m`;
  if (r < 1e8) return `${tenth(r, 1e5)} km`;
  return `${Math.floor(r / 1e6)} km`;
}

export function duration(seconds, tenths = false) {
  const whole = Math.floor(seconds * 10 + 1e-6) / 10;
  const minutes = Math.floor(whole / 60);
  const rest = tenths ? (whole % 60).toFixed(1) : String(Math.floor(whole % 60));
  return `${minutes}:${rest.padStart(tenths ? 4 : 2, '0')}`;
}
