(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var LOCAL_MAX = 800;   // cạnh dài tối đa khi xử lý trên máy
  var CLOUD_MAX = 512;   // mô hình AI dùng 512px
  var state = { style: "anime", mode: "local", img: null };

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  function setStatus(msg, isErr) { var s = $("status"); s.textContent = msg || ""; s.className = isErr ? "err" : ""; }

  function fitSize(w, h, max, mult) {
    var s = Math.min(1, max / Math.max(w, h));
    var nw = Math.max(mult, Math.round(w * s / mult) * mult), nh = Math.max(mult, Math.round(h * s / mult) * mult);
    return [nw, nh];
  }

  function drawScaled(img, max, mult) {
    var sz = fitSize(img.naturalWidth || img.width, img.naturalHeight || img.height, max, mult);
    var c = document.createElement("canvas"); c.width = sz[0]; c.height = sz[1];
    c.getContext("2d").drawImage(img, 0, 0, sz[0], sz[1]);
    return c;
  }

  function showOn(canvasEl, source) {
    canvasEl.width = source.width; canvasEl.height = source.height;
    canvasEl.getContext("2d").drawImage(source, 0, 0);
  }

  // --- chọn ảnh ---
  $("pick").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () {
      state.img = im; showOn($("preview"), drawScaled(im, 900, 1));
      $("empty").hidden = true; $("go").disabled = false; $("resultCard").hidden = true; setStatus("");
      URL.revokeObjectURL(url);
    };
    im.onerror = function () { setStatus("Không đọc được ảnh này.", true); };
    im.src = url;
  });

  // --- chọn phong cách / chế độ ---
  function bindGroup(id, attr, key) {
    $(id).addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      [].forEach.call($(id).children, function (x) { x.classList.remove("sel"); });
      b.classList.add("sel"); state[key] = b.getAttribute(attr); refreshMode();
    });
  }
  bindGroup("styles", "data-style", "style");
  bindGroup("modes", "data-mode", "mode");

  function refreshMode() {
    var cloud = state.mode === "cloud";
    $("cloudBox").hidden = !cloud;
    $("modeHint").textContent = cloud
      ? "Dùng AI trên mạng cho ảnh đẹp hơn (cần địa chỉ Worker, có giới hạn lượt mỗi ngày)."
      : "Chạy ngay trên điện thoại, không cần mạng, không giới hạn.";
  }
  $("strength").addEventListener("input", function () { $("strVal").textContent = Number(this.value).toFixed(2); });
  $("workerUrl").value = store("workerUrl") || "";
  $("workerUrl").addEventListener("change", function () { store("workerUrl", this.value.trim()); });

  // --- chuyển đổi ---
  $("go").addEventListener("click", function () {
    if (!state.img) return;
    $("go").disabled = true;
    var done = function () { $("go").disabled = false; };
    (state.mode === "cloud" ? runCloud() : runLocal()).then(done, function (err) {
      done(); setStatus(err && err.message ? err.message : "Có lỗi xảy ra.", true);
    });
  });

  function runLocal() {
    setStatus("Đang xử lý trên máy…");
    return new Promise(function (resolve, reject) {
      setTimeout(function () {   // cho giao diện kịp hiện chữ "Đang xử lý"
        try {
          var c = drawScaled(state.img, LOCAL_MAX, 1), ctx = c.getContext("2d");
          var src = ctx.getImageData(0, 0, c.width, c.height);
          var out = Filters.apply({ data: src.data, width: c.width, height: c.height }, state.style);
          ctx.putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
          showOn($("result"), c); $("resultCard").hidden = false; setStatus("Xong!");
          resolve();
        } catch (e) { reject(new Error("Xử lý ảnh thất bại: " + e.message)); }
      }, 30);
    });
  }

  function runCloud() {
    var url = ($("workerUrl").value || "").trim();
    if (!/^https:\/\//.test(url)) return Promise.reject(new Error("Hãy nhập địa chỉ Worker (bắt đầu bằng https://) trong phần Cài đặt AI."));
    store("workerUrl", url);
    setStatus("Đang gửi ảnh cho AI, chờ khoảng 10–30 giây…");
    var c = drawScaled(state.img, CLOUD_MAX, 8);
    var body = JSON.stringify({
      image: c.toDataURL("image/jpeg", 0.9), style: state.style,
      strength: Number($("strength").value), width: c.width, height: c.height
    });
    return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body })
      .then(function (r) {
        if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || ("Máy chủ trả lỗi " + r.status)); });
        return r.blob();
      })
      .then(function (blob) {
        return new Promise(function (resolve, reject) {
          var u = URL.createObjectURL(blob), im = new Image();
          im.onload = function () { showOn($("result"), im); URL.revokeObjectURL(u); $("resultCard").hidden = false; setStatus("Xong!"); resolve(); };
          im.onerror = function () { reject(new Error("Ảnh AI trả về bị lỗi.")); };
          im.src = u;
        });
      }, function (e) {
        if (e instanceof TypeError) throw new Error("Không kết nối được. Kiểm tra mạng hoặc địa chỉ Worker.");
        throw e;
      });
  }

  // --- lưu / chia sẻ ---
  $("save").addEventListener("click", function () {
    $("result").toBlob(function (blob) {
      if (!blob) return setStatus("Không tạo được file ảnh.", true);
      var file = new File([blob], "anime-" + Date.now() + ".png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(function () {});
      } else {
        var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove();
        setStatus("Đã tải ảnh về. Nếu không thấy, nhấn giữ vào ảnh để lưu.");
      }
    }, "image/png");
  });

  if ("serviceWorker" in navigator && location.protocol === "https:" && location.hostname !== "localhost") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
