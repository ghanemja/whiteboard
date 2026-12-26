// Agent Whiteboard · Janelle Ghanem · github.com/ghanemja/whiteboard · MITNC-1.0
//
// Right-angled lines with rounded corners, as SVG path data.
export function roundPath(pts, r = 12, short = 12) {
  const p = pts.map((q) => [...q]), [a, z] = p.slice(-2);
  const sx = Math.sign(z[0] - a[0]), sy = Math.sign(z[1] - a[1]);
  z[0] -= sx * short;
  z[1] -= sy * short;
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [x0, y0] = p[i - 1], [x, y] = p[i], [x1, y1] = p[i + 1];
    const k = Math.min(r, (Math.abs(x - x0) + Math.abs(y - y0)) / 2, (Math.abs(x1 - x) + Math.abs(y1 - y)) / 2);
    d += ` L${x - Math.sign(x - x0) * k} ${y - Math.sign(y - y0) * k} Q${x} ${y} ${x + Math.sign(x1 - x) * k} ${y + Math.sign(y1 - y) * k}`;
  }
  return `${d} L${z[0]} ${z[1]}`;
}
export function headPath(pts, size = 14, half = 8) {
  const [[a, b], [x, y]] = pts.slice(-2), ux = Math.sign(x - a), uy = Math.sign(y - b);
  return `M${x} ${y} L${x - ux * size - uy * half} ${y - uy * size - ux * half} L${x - ux * size + uy * half} ${y - uy * size + ux * half} Z`;
}
