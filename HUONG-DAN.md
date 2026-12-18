# Anime Cam: ảnh thật → Anime / Manga / Manhwa / Manhua

## App làm được gì
- **⚡ Nhanh (trên máy):** chạy ngay trong điện thoại, không cần mạng, không giới hạn số ảnh, đủ 4 phong cách.
- **✨ AI nâng cao (tuỳ chọn):** gửi ảnh lên AI (Cloudflare, miễn phí có hạn mức) cho ảnh đẹp hơn. Cần làm Bước 2 bên dưới.

## Bước 1. Có file APK (miễn phí, không cần cài gì lên máy tính)
1. Vào https://github.com, đăng ký / đăng nhập, bấm **New repository**, đặt tên `anime-cam`, chọn **Public**, bấm Create.
2. Giải nén file zip này. Trong repo vừa tạo bấm **uploading an existing file**, kéo **toàn bộ nội dung** thư mục đã giải nén vào
   (nhớ cả thư mục ẩn `.github`; nếu kéo thả không lên được thư mục ẩn, bật "hiện file ẩn" trên máy tính của bạn).
3. Bấm **Commit changes**. GitHub tự build, mất khoảng 5–8 phút.
4. Vào tab **Actions** → bấm lần chạy mới nhất (dấu ✓ xanh) → kéo xuống mục **Artifacts** → tải **anime-cam-apk**.
5. Giải nén, chép `app-debug.apk` sang điện thoại, mở lên và cài (cho phép "cài từ nguồn không xác định" nếu máy hỏi).

Nếu dấu ❌ đỏ: bấm vào bước bị lỗi, chụp màn hình gửi lại cho mình.

## Bước 2 (tuỳ chọn). Bật "AI nâng cao"
1. Đăng ký miễn phí tại https://dash.cloudflare.com (không cần thẻ).
2. **Workers & Pages → Create → Create Worker** → đặt tên → Deploy → **Edit code**.
3. Xoá code mẫu, dán toàn bộ nội dung file `worker/worker.js` → **Deploy**.
4. Vào **Settings → Bindings → Add → Workers AI**, đặt tên biến là `AI` → Save.
5. Copy địa chỉ Worker (dạng `https://ten.ten.workers.dev`), dán vào app ở mục **Cài đặt AI**.
6. (Khuyên dùng) Tạo thêm **KV namespace** tên bất kỳ, gắn vào Worker với tên biến `LIMIT` để mỗi người tối đa 15 ảnh/ngày, tránh hết hạn mức chung.

## Lưu ý
- Hạn mức miễn phí của Cloudflare là **chung cho cả app**. Nếu nhiều người dùng, nên giữ KV giới hạn lượt.
- Ảnh người thật được gửi lên máy chủ khi dùng "AI nâng cao". Chế độ "Nhanh" thì ảnh không rời khỏi điện thoại.
- File APK này là bản **debug** (đủ để cài và dùng). Muốn đăng lên Google Play cần ký bản release, báo mình sẽ làm tiếp.
- Chạy kiểm tra tự động: `npm install && npm test`.
