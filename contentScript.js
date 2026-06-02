(() => {
  if (window.__CLICK_NOTES_LOADED__) return;
  window.__CLICK_NOTES_LOADED__ = true;

  let captureEnabled = true; // du kan koppla toggle senare
  let hovered = null;
  let notes = [];
  let layer = null;

  function ensureLayer() {
    if (layer && document.body.contains(layer)) return layer;
    layer = document.createElement("div");
    layer.id = "cn-layer";
    document.body.appendChild(layer);
    return layer;
  }

  function getRect(el) {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x + scrollX),
      y: Math.round(r.y + scrollY),
      width: Math.round(r.width),
      height: Math.round(r.height)
    };
  }

  function getText(el) {
    return (el.innerText || el.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
  }

  function resolveTarget(el) {
    return el.closest("button,a,[role='button'],input,textarea") || el;
  }

  function renderPins() {
    const l = ensureLayer();
    l.innerHTML = "";

    notes.forEach((n, i) => {
      const pin = document.createElement("div");
      pin.style.position = "absolute";
      pin.style.left = n.rect.x + "px";
      pin.style.top = n.rect.y + "px";
      pin.style.width = "20px";
      pin.style.height = "20px";
      pin.style.background = "red";
      pin.style.color = "white";
      pin.style.fontSize = "12px";
      pin.style.display = "flex";
      pin.style.alignItems = "center";
      pin.style.justifyContent = "center";
      pin.style.borderRadius = "50%";
      pin.style.zIndex = 999999;
      pin.textContent = String(i + 1);

      l.appendChild(pin);
    });
  }

  function onClick(e) {
    if (!captureEnabled) return;

    const el = resolveTarget(e.target);
    if (!el) return;

    e.preventDefault();
    e.stopPropagation();

    notes.push({
      text: getText(el),
      rect: getRect(el),
      comment: ""
    });

    renderPins();
  }

  function buildExportText() {
    const lines = [
      "CLICK NOTES EXPORT",
      "",
      "The screenshot contains numbered markers matching notes below.",
      ""
    ];

    notes.forEach((n, i) => {
      lines.push(`[${i + 1}]`);
      lines.push(n.text || "No text");
      lines.push("");
    });

    return lines.join("\n");
  }

  async function copyExport() {
    if (!notes.length) return;

    // 1. screenshot från background
    const resp = await chrome.runtime.sendMessage({
      type: "CLICK_NOTES_CAPTURE"
    });

    const image = resp?.image;

    // 2. text
    const textBlob = new Blob([buildExportText()], {
      type: "text/plain"
    });

    const items = {
      "text/plain": textBlob
    };

    if (image) {
      const blob = await (await fetch(image)).blob();
      items["image/png"] = blob;
    }

    await navigator.clipboard.write([
      new ClipboardItem(items)
    ]);

    // 3. clear state
    notes = [];
    ensureLayer().innerHTML = "";
  }

  document.addEventListener("click", onClick, true);

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      copyExport();
    }

    if (e.key === "Escape") {
      notes = [];
      ensureLayer().innerHTML = "";
    }
  });
})();