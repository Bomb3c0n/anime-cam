// Kiểm tra tự động: bộ lọc ảnh + Worker. Chạy: npm test
const fs = require("fs"), path = require("path"), assert = require("assert");
const { PNG } = require("pngjs");
const F = require("../www/filters.js");

let passed = 0;
function test(name, fn) {
  try { const r = fn(); if (r && r.then) throw new Error("dùng testAsync"); passed++; console.log("  ✓", name); }
  catch (e) { console.error("  ✗", name, "\n   ", e.message); process.exitCode = 1; }
}
const queue = [];
function testAsync(name, fn) { queue.push([name, fn]); }

// Ảnh giả lập: nền gradient, mặt da có nhiễu, tóc đen, mắt.
function makePhoto(w, h) {
  const img = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let r = 90 + 80 * (x / w), g = 140 + 60 * (y / h), b = 200 - 60 * (x / w);
    const fx = (x - w / 2) / (w * 0.26), fy = (y - h * 0.55) / (h * 0.34);
    if (fx * fx + fy * fy < 1) { r = 232; g = 178; b = 150; }                                  // mặt
    const hx = (x - w / 2) / (w * 0.3), hy = (y - h * 0.4) / (h * 0.3);
    if (hx * hx + hy * hy < 1 && fy < -0.2) { r = 35; g = 25; b = 30; }                        // tóc
    for (const ex of [-0.12, 0.12]) {
      const ax = (x - w * (0.5 + ex)) / (w * 0.04), ay = (y - h * 0.55) / (h * 0.025);
      if (ax * ax + ay * ay < 1) { r = 40; g = 30; b = 25; }                                   // mắt
    }
    const n = (rnd() - 0.5) * 24;                                                              // nhiễu ảnh chụp
    img.data[i] = r + n; img.data[i + 1] = g + n; img.data[i + 2] = b + n; img.data[i + 3] = 255;
  }
  return img;
}
function savePng(img, file) {
  const p = new PNG({ width: img.width, height: img.height }); p.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length);
  fs.mkdirSync("test-output", { recursive: true }); fs.writeFileSync(path.join("test-output", file), PNG.sync.write(p));
}
const countColors = (img) => { const s = new Set(); for (let i = 0; i < img.data.length; i += 4) s.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]); return s.size; };

console.log("Bộ lọc ảnh");
const photo = makePhoto(320, 240);
const t0 = Date.now();
const outs = {};
for (const s of F.STYLES) {
  test(`${s}: giữ kích thước, alpha đục, không lỗi`, () => {
    outs[s] = F.apply(photo, s);
    assert.strictEqual(outs[s].width, 320); assert.strictEqual(outs[s].height, 240);
    for (let i = 3; i < outs[s].data.length; i += 4) assert.strictEqual(outs[s].data[i], 255);
    savePng(outs[s], `${s}.png`);
  });
}
savePng(photo, "original.png");
test("ảnh gốc không bị sửa đổi", () => {
  const again = makePhoto(320, 240);
  assert.deepStrictEqual(Array.from(photo.data), Array.from(again.data));
});
test("anime/manhwa/manhua: vùng da phẳng hơn ảnh gốc (nhiễu giảm > 60%)", () => {
  const std = (img) => { let s = 0, s2 = 0, n = 0;
    for (let y = 150; y < 190; y++) for (let x = 140; x < 180; x++) { const v = img.data[(y * 320 + x) * 4 + 1]; s += v; s2 += v * v; n++; }
    return Math.sqrt(s2 / n - (s / n) ** 2); };
  const base = std(photo); assert.ok(base > 5, "ảnh gốc phải có nhiễu: " + base);
  for (const k of ["anime", "manhwa", "manhua"]) assert.ok(std(outs[k]) < base * 0.4, `${k}: ${std(outs[k]).toFixed(2)} vs ${base.toFixed(2)}`);
});
test("manga: chỉ có đen và trắng", () => {
  const d = outs.manga.data;
  for (let i = 0; i < d.length; i += 4) assert.ok((d[i] === 0 || d[i] === 255) && d[i] === d[i + 1] && d[i] === d[i + 2]);
});
test("manga: có cả đen lẫn trắng (không bị trắng/đen toàn bộ)", () => {
  let black = 0, n = outs.manga.data.length / 4;
  for (let i = 0; i < outs.manga.data.length; i += 4) if (outs.manga.data[i] === 0) black++;
  assert.ok(black / n > 0.05 && black / n < 0.7, `tỉ lệ đen ${(black / n).toFixed(2)}`);
});
test("các phong cách cho kết quả khác nhau", () => {
  const diff = (a, b) => { let s = 0; for (let i = 0; i < a.data.length; i += 4) s += Math.abs(a.data[i] - b.data[i]); return s; };
  assert.ok(diff(outs.anime, outs.manhwa) > 0); assert.ok(diff(outs.anime, outs.manhua) > 0); assert.ok(diff(outs.manhwa, outs.manhua) > 0);
});
test("có nét viền ở chỗ biên (anime)", () => {
  const w = 320, y = 130; let dark = 0;
  for (let x = 0; x < w; x++) if (outs.anime.data[(y * w + x) * 4] < 60 && outs.anime.data[(y * w + x) * 4 + 1] < 60) dark++;
  assert.ok(dark > 0);
});
test("phong cách sai báo lỗi rõ ràng", () => { assert.throws(() => F.apply(photo, "xyz"), /không hợp lệ/); });
test("ảnh rất nhỏ (1x1, 3x3) không làm lỗi", () => {
  for (const s of F.STYLES) for (const n of [1, 3]) F.apply({ width: n, height: n, data: new Uint8ClampedArray(n * n * 4).fill(128) }, s);
});
test("tốc độ: ảnh 800x600 mỗi phong cách < 15 giây", () => {
  const big = makePhoto(800, 600);
  for (const s of F.STYLES) { const t = Date.now(); F.apply(big, s); const ms = Date.now() - t; assert.ok(ms < 15000, `${s} ${ms}ms`); console.log(`      ${s}: ${ms}ms`); }
});

console.log("Worker");
const SMALL_B64 = Buffer.from("fakeimagebytes").toString("base64");
async function loadWorker() {
  const tmp = path.join("test-output", "worker.mjs");
  fs.mkdirSync("test-output", { recursive: true }); fs.copyFileSync("worker/worker.js", tmp);
  return (await import(path.resolve(tmp))).default;
}
const req = (body, method = "POST") => new Request("https://w.test/", { method, body: body === undefined ? undefined : JSON.stringify(body) });
function mockEnv(extra = {}) {
  const calls = [];
  return { calls, AI: { run: async (model, input) => { calls.push({ model, input }); return new Uint8Array([137, 80, 78, 71]); } }, ...extra };
}
testAsync("OPTIONS trả CORS", async (W) => { const r = await W.fetch(req(undefined, "OPTIONS"), mockEnv()); assert.strictEqual(r.status, 204); assert.strictEqual(r.headers.get("access-control-allow-origin"), "*"); });
testAsync("GET bị từ chối 405", async (W) => { assert.strictEqual((await W.fetch(req(undefined, "GET"), mockEnv())).status, 405); });
testAsync("thiếu ảnh / sai phong cách / base64 bẩn -> 400", async (W) => {
  for (const b of [{ style: "anime" }, { style: "bad", image: SMALL_B64 }, { style: "anime", image: "<script>" }]) assert.strictEqual((await W.fetch(req(b), mockEnv())).status, 400);
  const bad = await W.fetch(new Request("https://w.test/", { method: "POST", body: "không phải json" }), mockEnv()); assert.strictEqual(bad.status, 400);
});
testAsync("ảnh quá lớn -> 413", async (W) => { assert.strictEqual((await W.fetch(req({ style: "anime", image: "A".repeat(1_600_000) }), mockEnv())).status, 413); });
testAsync("gọi AI đúng tham số, trả PNG, chặn giá trị bất thường", async (W) => {
  const env = mockEnv();
  const r = await W.fetch(req({ style: "manhwa", image: "data:image/jpeg;base64," + SMALL_B64, strength: 99, width: 9999, height: 10 }), env);
  assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get("content-type"), "image/png");
  const inp = env.calls[0].input;
  assert.strictEqual(inp.image_b64, SMALL_B64); assert.strictEqual(inp.strength, 0.9); assert.strictEqual(inp.width, 512); assert.strictEqual(inp.height, 256);
  assert.ok(/manhwa/.test(inp.prompt)); assert.ok(env.calls[0].model.includes("img2img"));
});
testAsync("AI lỗi -> 502 có thông báo; thiếu binding -> 500", async (W) => {
  const bad = { AI: { run: async () => { throw new Error("boom"); } } };
  const r = await W.fetch(req({ style: "anime", image: SMALL_B64 }), bad); assert.strictEqual(r.status, 502); assert.ok((await r.json()).error.includes("boom"));
  assert.strictEqual((await W.fetch(req({ style: "anime", image: SMALL_B64 }), {})).status, 500);
});
testAsync("giới hạn lượt/ngày: lượt 16 bị chặn 429", async (W) => {
  const store = new Map();
  const env = mockEnv({ LIMIT: { get: async (k) => store.get(k) || null, put: async (k, v) => { store.set(k, v); } } });
  for (let i = 0; i < 15; i++) assert.strictEqual((await W.fetch(req({ style: "anime", image: SMALL_B64 }), env)).status, 200);
  assert.strictEqual((await W.fetch(req({ style: "anime", image: SMALL_B64 }), env)).status, 429);
});

console.log("Cấu trúc dự án");
test("file bắt buộc của web app tồn tại", () => {
  for (const f of ["index.html", "app.js", "filters.js", "manifest.json", "sw.js", "icon-192.png", "icon-512.png"]) assert.ok(fs.existsSync(path.join("www", f)), f);
});
test("index.html tham chiếu đúng script và id mà app.js dùng", () => {
  const html = fs.readFileSync("www/index.html", "utf8"), js = fs.readFileSync("www/app.js", "utf8");
  for (const m of js.matchAll(/\$\("([A-Za-z]+)"\)/g)) assert.ok(html.includes(`id="${m[1]}"`), "thiếu id " + m[1]);
  assert.ok(html.includes('src="filters.js"') && html.includes('src="app.js"'));
});
test("app.js và sw.js đúng cú pháp", () => { new Function(fs.readFileSync("www/app.js", "utf8")); new Function(fs.readFileSync("www/sw.js", "utf8")); });
test("manifest.json và capacitor.config.json hợp lệ", () => {
  const m = JSON.parse(fs.readFileSync("www/manifest.json", "utf8")); assert.ok(m.name && m.icons.length === 2);
  const c = JSON.parse(fs.readFileSync("capacitor.config.json", "utf8")); assert.strictEqual(c.webDir, "www"); assert.ok(/^[a-z]+(\.[a-z]+)+$/.test(c.appId));
});

(async () => {
  const W = await loadWorker();
  for (const [name, fn] of queue) {
    try { await fn(W); passed++; console.log("  ✓", name); } catch (e) { console.error("  ✗", name, "\n   ", e.message); process.exitCode = 1; }
  }
  console.log(process.exitCode ? "\nCÓ LỖI" : `\nTất cả ${passed} kiểm tra đều đạt (${Date.now() - t0}ms)`);
})();
