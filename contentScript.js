(() => {
  if (window.__CLICK_NOTES_LOADED__) return;
  window.__CLICK_NOTES_LOADED__ = true;

  let captureEnabled = false;
  let hovered = null;
  let modalOpen = false;
  let notes = []; // 👈 TEMPORÄRT IN-MINNE
  let pinLayer = null;

  function ensureLayer() {
    if (pinLayer && document.body.contains(pinLayer)) return pinLayer;
    pinLayer = document.createElement("div");
    pinLayer.id = "click-notes-layer";
    document.body.appendChild(pinLayer);
    return pinLayer;
  }

  function getRect(el) {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x + scrollX),
      y: Math.round(r.y + scrollY),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  }

  function getText(el) {
    return (el.innerText || el.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
  }

  function highlight(el) {
    el.classList.add("cn-hover");
  }

  function clearHover(el) {
    el?.classList.remove("cn-hover");
  }

  function resolveTarget(el) {
    return el.closest("button,a,[role='button'],input,textarea") || el;
  }

  function renderPins() {
    const layer = ensureLayer();
    layer.innerHTML = "";

    notes.forEach((n, i) => {
      const overlay = document.createElement("div");
      overlay.className = "cn-overlay";
      overlay.style.left = n.rect.x + "px";
      overlay.style.top = n.rect.y + "px";
      overlay.style.width = n.rect.width + "px";
      overlay.style.height = n.rect.height + "px";

      const badge = document.createElement("div");
      badge.className = "cn-badge";
      badge.textContent = String(i + 1);

      overlay.appendChild(badge);
      layer.appendChild(overlay);
    });
  }

  function onMove(e) {
    if (!captureEnabled || modalOpen) return;
    const el = resolveTarget(e.target);
    if (hovered !== el) {
      clearHover(hovered);
      hovered = el;
      highlight(el);
    }
  }

  function onClick(e) {
    if (!captureEnabled || modalOpen) return;

    const el = resolveTarget(e.target);
    e.preventDefault();
    e.stopPropagation();

    const rect = getRect(el);

    notes.push({
      element: el,
      rect,
      text: getText(el),
      comment: ""
    });

    renderPins();
  }

  async function copyExport() {
    if (notes.length === 0) return;

    modalOpen = true;

    // 1. screenshot (FULLPAGE via background)
    const resp = await chrome.runtime.sendMessage({
      type: "CLICK_NOTES_CAPTURE_FULLPAGE"
    });

    const image = resp?.image;

    // 2. build text
    const text = [
      "CLICK NOTES EXPORT",
      "",
      "The image contains numbered markers matching notes below.",
      ""
    ];

    notes.forEach((n, i) => {
      text.push(`[${i + 1}]`);
      text.push(n.text || "No text");
      text.push("");
    });

    const textBlob = new Blob([text.join("\n")], { type: "text/plain" });

    // 3. clipboard (text + image)
    const items = {
      "text/plain": textBlob
    };

    if (image) {
      const res = await fetch(image);
      const blob = await res.blob();
      items["image/png"] = blob;
    }

    await navigator.clipboard.write([
      new ClipboardItem(items)
    ]);

    // 4. CLEAR EVERYTHING
    notes = [];
    ensureLayer().innerHTML = "";

    modalOpen = false;
  }

  function toggleCapture() {
    captureEnabled = !captureEnabled;
  }

  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("click", onClick, true);

  // hotkeys
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      captureEnabled = false;
      hovered = null;
    }

    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      copyExport();
    }
  });

  // exposed (optional UI button can call this)
  window.ClickNotes = {
    copy: copyExport,
    toggle: toggleCapture
  };
})();