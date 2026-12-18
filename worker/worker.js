// Cloudflare Worker: nhận ảnh từ app, gọi AI (image-to-image) và trả ảnh về.
// Cần gắn "Workers AI" với tên biến (binding) là: AI
// (Tuỳ chọn) gắn KV tên LIMIT để giới hạn số ảnh mỗi người mỗi ngày.

const MODEL = "@cf/runwayml/stable-diffusion-v1-5-img2img";
const DAILY_LIMIT = 15;
const MAX_IMAGE_B64 = 1_500_000; // ~1.1MB sau khi giải mã, app đã thu nhỏ ảnh trước

const NEGATIVE =
  "photo, photorealistic, realistic skin, blurry, lowres, deformed, extra fingers, text, watermark, signature";

export const STYLES = {
  anime:
    "anime style illustration, clean lineart, vibrant colors, cel shading, detailed eyes, masterpiece, best quality",
  manga:
    "black and white manga panel, japanese manga, ink lineart, screentone shading, monochrome, high contrast",
  manhwa:
    "korean manhwa webtoon style, soft pastel coloring, delicate lineart, beautiful character, glossy lighting",
  manhua:
    "chinese manhua donghua style, rich saturated colors, sharp lineart, detailed, dramatic lighting",
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "POST") return json({ error: "Chỉ hỗ trợ POST" }, 405);

    let body;
    try { body = await request.json(); } catch { return json({ error: "Dữ liệu không hợp lệ" }, 400); }

    const style = body && body.style;
    if (!STYLES[style]) return json({ error: "Phong cách không hợp lệ" }, 400);

    let b64 = body.image;
    if (typeof b64 !== "string") return json({ error: "Thiếu ảnh" }, 400);
    b64 = b64.replace(/^data:image\/\w+;base64,/, "");
    if (!/^[A-Za-z0-9+/=]+$/.test(b64)) return json({ error: "Ảnh không hợp lệ" }, 400);
    if (b64.length > MAX_IMAGE_B64) return json({ error: "Ảnh quá lớn" }, 413);

    let strength = Number(body.strength);
    if (!Number.isFinite(strength)) strength = 0.6;
    strength = Math.min(0.9, Math.max(0.3, strength));

    const dim = (v) => {
      v = Math.round(Number(v) / 8) * 8;
      return Number.isFinite(v) ? Math.min(512, Math.max(256, v)) : 512;
    };
    const width = dim(body.width), height = dim(body.height);

    // Giới hạn lượt dùng (nếu có KV)
    if (env.LIMIT) {
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const key = `${new Date().toISOString().slice(0, 10)}:${ip}`;
      const used = parseInt((await env.LIMIT.get(key)) || "0", 10);
      if (used >= DAILY_LIMIT) return json({ error: "Hết lượt hôm nay, thử lại ngày mai" }, 429);
      await env.LIMIT.put(key, String(used + 1), { expirationTtl: 86400 });
    }

    if (!env.AI) return json({ error: "Worker chưa gắn Workers AI (biến AI)" }, 500);

    try {
      const result = await env.AI.run(MODEL, {
        prompt: STYLES[style],
        negative_prompt: NEGATIVE,
        image_b64: b64,
        width,
        height,
        strength,
        guidance: 7.5,
        num_steps: 20,
      });
      return new Response(result, { headers: { "content-type": "image/png", ...CORS } });
    } catch (e) {
      return json({ error: "AI lỗi: " + (e && e.message ? e.message : "không rõ") }, 502);
    }
  },
};
