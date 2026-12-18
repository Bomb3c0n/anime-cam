/*
 * Bộ lọc chuyển ảnh thật -> anime / manga / manhwa / manhua.
 * Chạy hoàn toàn trên điện thoại (offline), không cần mạng, không giới hạn số ảnh.
 * Hàm thuần: nhận {data: RGBA, width, height}, trả về ảnh mới cùng định dạng.
 * Dùng được cả trong trình duyệt (window.Filters) lẫn Node (để test).
 */
(function (root) {
  "use strict";

  function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

  function newImage(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }

  function toGray(img) {
    var n = img.width * img.height, g = new Float32Array(n), d = img.data;
    for (var i = 0; i < n; i++) {
      g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    }
    return g;
  }

  // Làm mịn giữ cạnh (bilateral): xoá chi tiết da/texture nhưng giữ đường viền.
  function bilateral(img, radius, sigmaS, sigmaR) {
    var w = img.width, h = img.height, src = img.data, out = newImage(w, h), dst = out.data;
    var size = radius * 2 + 1, spatial = new Float32Array(size * size), k = 0, dy, dx;
    for (dy = -radius; dy <= radius; dy++) {
      for (dx = -radius; dx <= radius; dx++) {
        spatial[k++] = Math.exp(-(dx * dx + dy * dy) / (2 * sigmaS * sigmaS));
      }
    }
    var range = new Float32Array(766); // tổng chênh lệch |r|+|g|+|b|
    for (var i = 0; i < 766; i++) range[i] = Math.exp(-(i * i) / (2 * sigmaR * sigmaR * 9));
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var p = (y * w + x) * 4, r0 = src[p], g0 = src[p + 1], b0 = src[p + 2];
        var sr = 0, sg = 0, sb = 0, sw = 0; k = 0;
        for (dy = -radius; dy <= radius; dy++) {
          var yy = y + dy; if (yy < 0) yy = 0; else if (yy >= h) yy = h - 1;
          for (dx = -radius; dx <= radius; dx++) {
            var xx = x + dx; if (xx < 0) xx = 0; else if (xx >= w) xx = w - 1;
            var q = (yy * w + xx) * 4;
            var diff = Math.abs(src[q] - r0) + Math.abs(src[q + 1] - g0) + Math.abs(src[q + 2] - b0);
            var wt = spatial[k++] * range[diff];
            sr += src[q] * wt; sg += src[q + 1] * wt; sb += src[q + 2] * wt; sw += wt;
          }
        }
        dst[p] = sr / sw; dst[p + 1] = sg / sw; dst[p + 2] = sb / sw; dst[p + 3] = 255;
      }
    }
    return out;
  }

  // Độ mạnh cạnh (Sobel) trên ảnh xám.
  function sobel(gray, w, h) {
    var mag = new Float32Array(w * h);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x;
        var gx = -gray[i - w - 1] - 2 * gray[i - 1] - gray[i + w - 1] +
                  gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1];
        var gy = -gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1] +
                  gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1];
        mag[i] = Math.sqrt(gx * gx + gy * gy);
      }
    }
    return mag;
  }

  function saturate(r, g, b, s) {
    var l = 0.299 * r + 0.587 * g + 0.114 * b;
    return [clamp(l + (r - l) * s), clamp(l + (g - l) * s), clamp(l + (b - l) * s)];
  }

  // Cấu hình từng phong cách màu.
  var PRESETS = {
    anime: { passes: 2, levels: 6, sat: 1.3, contrast: 1.05, pastel: 0, tint: [1, 1, 1],
             edgeThresh: 60, edgeStrength: 0.9, line: [30, 25, 45] },
    manhwa: { passes: 3, levels: 10, sat: 1.05, contrast: 0.98, pastel: 0.14, tint: [1.02, 1.0, 1.02],
              edgeThresh: 90, edgeStrength: 0.6, line: [90, 60, 70] },
    manhua: { passes: 2, levels: 5, sat: 1.45, contrast: 1.12, pastel: 0, tint: [1.04, 1.0, 0.94],
              edgeThresh: 50, edgeStrength: 0.95, line: [20, 15, 25] }
  };

  function colorStyle(img, p) {
    var w = img.width, h = img.height, cur = img, i;
    for (i = 0; i < p.passes; i++) cur = bilateral(cur, 3, 3, 40);
    var out = newImage(w, h), d = cur.data, o = out.data, n = w * h;
    var step = 255 / (p.levels - 1), Q = 0.7; // Q: độ "phẳng" của mảng màu
    for (i = 0; i < n; i++) {
      var s = saturate(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], p.sat);
      var r = s[0], g = s[1], b = s[2];
      var L = 0.299 * r + 0.587 * g + 0.114 * b;
      // Chỉ chia mức theo độ sáng, giữ nguyên sắc độ -> không bị loang đốm màu da
      var Lc = clamp((L - 128) * p.contrast + 128);
      var tone = Math.round(Lc / step) * step;
      var Ln = Lc * (1 - Q) + tone * Q, k = L > 1 ? Ln / L : 1;
      r = r * k; g = g * k; b = b * k;
      r = r * p.tint[0]; g = g * p.tint[1]; b = b * p.tint[2];
      if (p.pastel) { r += (255 - r) * p.pastel; g += (255 - g) * p.pastel; b += (255 - b) * p.pastel; }
      o[i * 4] = clamp(r); o[i * 4 + 1] = clamp(g); o[i * 4 + 2] = clamp(b); o[i * 4 + 3] = 255;
    }
    // Nét viền: tính độ đậm, làm dày theo kích thước ảnh, rồi vẽ đè
    var mag = sobel(toGray(cur), w, h), a = new Float32Array(n), c;
    for (i = 0; i < n; i++) {
      if (mag[i] > p.edgeThresh) a[i] = Math.min(1, (mag[i] - p.edgeThresh) / p.edgeThresh + 0.5) * p.edgeStrength;
    }
    var rad = Math.round(Math.min(w, h) / 350);
    if (rad > 0) a = dilate(a, w, h, rad);
    for (i = 0; i < n; i++) {
      if (a[i] > 0) for (c = 0; c < 3; c++) o[i * 4 + c] = o[i * 4 + c] * (1 - a[i]) + p.line[c] * a[i];
    }
    return out;
  }

  // Làm dày nét: lấy giá trị lớn nhất trong cửa sổ (2r+1)^2.
  function dilate(a, w, h, r) {
    var tmp = new Float32Array(a.length), out = new Float32Array(a.length), x, y, k, m, v;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      m = 0; for (k = -r; k <= r; k++) { var xx = x + k; if (xx >= 0 && xx < w) { v = a[y * w + xx]; if (v > m) m = v; } }
      tmp[y * w + x] = m;
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      m = 0; for (k = -r; k <= r; k++) { var yy = y + k; if (yy >= 0 && yy < h) { v = tmp[yy * w + x]; if (v > m) m = v; } }
      out[y * w + x] = m;
    }
    return out;
  }

  // Manga: đen trắng thuần, nét mực + chấm lưới (screentone) theo độ tối.
  function manga(img) {
    var w = img.width, h = img.height;
    var sm = bilateral(img, 3, 3, 30);
    var gray = toGray(sm), mag = sobel(gray, w, h);
    var out = newImage(w, h), o = out.data;
    var cell = Math.max(3, Math.round(Math.min(w, h) / 120));
    var ang = Math.PI / 4, ca = Math.cos(ang), sa = Math.sin(ang);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = y * w + x;
        var lum = (gray[i] / 255 - 0.5) * 1.25 + 0.55; // tăng tương phản, hơi sáng
        lum = lum < 0 ? 0 : lum > 1 ? 1 : lum;
        var dark = 1 - lum, black = false;
        if (mag[i] > 85) black = true;           // nét mực
        else if (dark > 0.82) black = true;      // vùng rất tối: đen đặc
        else if (dark > 0.12) {                  // vùng giữa: chấm lưới
          var u = (x * ca + y * sa) / cell, v = (-x * sa + y * ca) / cell;
          var fx = u - Math.floor(u) - 0.5, fy = v - Math.floor(v) - 0.5;
          var dist = Math.sqrt(fx * fx + fy * fy);
          black = dist < 0.7071 * Math.sqrt(dark);
        }
        var val = black ? 0 : 255;
        o[i * 4] = val; o[i * 4 + 1] = val; o[i * 4 + 2] = val; o[i * 4 + 3] = 255;
      }
    }
    return out;
  }

  function apply(img, style) {
    if (style === "manga") return manga(img);
    if (PRESETS[style]) return colorStyle(img, PRESETS[style]);
    throw new Error("Phong cách không hợp lệ: " + style);
  }

  var api = { apply: apply, bilateral: bilateral, sobel: sobel, toGray: toGray,
              STYLES: ["anime", "manga", "manhwa", "manhua"] };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Filters = api;
})(typeof self !== "undefined" ? self : this);
