const { PNG } = require("pngjs"); const fs = require("fs");
function icon(n) {
  const p = new PNG({ width: n, height: n });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, t = (x + y) / (2 * n);
    let r = 139 + (236 - 139) * t, g = 92 + (72 - 92) * t, b = 246 + (153 - 246) * t;
    const dx = x - n / 2, dy = y - n / 2, d = Math.sqrt(dx * dx + dy * dy);
    if (d < n * 0.3 && d > n * 0.2) { r = g = b = 255; }                       // vòng ống kính
    if (d < n * 0.1) { r = 255; g = 255; b = 255; }                            // tâm
    p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; p.data[i + 3] = 255;
  }
  fs.writeFileSync(`www/icon-${n}.png`, PNG.sync.write(p));
}
icon(192); icon(512);
