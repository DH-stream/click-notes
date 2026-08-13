const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.children = [];
    this.parentElement = null;
    this.style = {};
    this.dataset = {};
    this.classList = new Set();
    this.listeners = new Map();
    this.namedChildren = new Map();
    this.id = "";
    this.innerHTML = "";
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter(
      (child) => child !== this,
    );
    this.parentElement = null;
  }

  contains(node) {
    return this.children.some((child) => child === node || child.contains(node));
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: 292, height: 160 };
  }

  querySelector(selector) {
    if (!selector.startsWith("#")) return null;
    const id = selector.slice(1);
    if (!this.namedChildren.has(id)) {
      const child = new FakeElement(id === "click-notes-text" ? "textarea" : "button");
      child.id = id;
      this.namedChildren.set(id, child);
    }
    return this.namedChildren.get(id);
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  removeEventListener(type, listener) {
    if (this.listeners.get(type) === listener) this.listeners.delete(type);
  }

  focus() {}
  select() {}
  closest() { return null; }
}

function loadContentScript({ getNotes }) {
  const body = new FakeElement("body");
  const documentListeners = new Map();
  const windowListeners = new Map();
  let messageListener;
  const getCalls = [];

  const document = {
    body,
    hidden: false,
    addEventListener(type, listener) { documentListeners.set(type, listener); },
    createElement(tagName) { return new FakeElement(tagName); },
    querySelectorAll() { return []; },
  };
  const window = {
    __CLICK_NOTES_LOADED__: false,
    innerWidth: 1200,
    innerHeight: 800,
    scrollX: 0,
    scrollY: 0,
    location: { href: "https://example.test/" },
    addEventListener(type, listener) { windowListeners.set(type, listener); },
    removeEventListener(type, listener) { if (windowListeners.get(type) === listener) windowListeners.delete(type); },
  };
  const chrome = {
    runtime: {
      id: "test-extension",
      onMessage: { addListener(listener) { messageListener = listener; } },
    },
    storage: { local: { get(defaults) { getCalls.push(defaults); return getNotes(); } } },
  };

  const context = vm.createContext({
    window,
    document,
    chrome,
    HTMLElement: FakeElement,
    Node: { ELEMENT_NODE: 1 },
    CSS: undefined,
    requestAnimationFrame(callback) { callback(); },
    setTimeout,
    clearTimeout,
    console,
  });
  const source = fs.readFileSync("contentScript.js", "utf8");
  vm.runInContext(source, context, { filename: "contentScript.js" });

  return { body, getCalls, messageListener };
}

test("concurrent edit opens create one modal and keep state aligned", async () => {
  const pending = [];
  const note = { tagName: "button", text: "Save", comment: "Existing note" };
  const runtime = loadContentScript({
    getNotes: () => new Promise((resolve) => pending.push(resolve)),
  });

  const message = { type: "CLICK_NOTES_EDIT_NOTE", noteIndex: 0 };
  runtime.messageListener(message, {}, () => {});
  runtime.messageListener(message, {}, () => {});

  assert.equal(
    runtime.getCalls.length,
    1,
    "a second open request must be ignored while the first is pending",
  );

  pending.forEach((resolve) => resolve({ notes: [note] }));
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(
    runtime.body.children.filter((child) => child.id === "click-notes-modal").length,
    1,
    "the DOM must contain one edit modal",
  );

  const modal = runtime.body.children.find(
    (child) => child.id === "click-notes-modal",
  );
  modal.querySelector("#click-notes-cancel").listeners.get("click")();
  assert.equal(
    runtime.body.children.filter((child) => child.id === "click-notes-modal").length,
    0,
    "closing the modal must remove its only DOM root",
  );
});
