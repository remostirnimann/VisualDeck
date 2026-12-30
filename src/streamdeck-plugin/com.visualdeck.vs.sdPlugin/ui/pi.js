// Minimal Property Inspector helper: binds elements with data-setting="name" to the action settings.
let socket, context, settings = {};

function readInputs() {
  document.querySelectorAll("[data-setting]").forEach((el) => {
    settings[el.dataset.setting] = el.type === "checkbox" ? el.checked : el.value;
  });
}

function writeInputs() {
  document.querySelectorAll("[data-setting]").forEach((el) => {
    const v = settings[el.dataset.setting];
    if (el.type === "checkbox") el.checked = !!v;
    else if (v !== undefined) el.value = v;
    else if (el.tagName === "SELECT") settings[el.dataset.setting] = el.value;
  });
  window.onSettingsLoaded?.(settings);
}

function save() {
  readInputs();
  window.onSettingsLoaded?.(settings);
  socket?.send(JSON.stringify({ event: "setSettings", context, payload: settings }));
}

const LANGUAGES = ["de", "es", "fr", "it", "ja", "nl", "pl", "pt", "tr"];
let translated = false;

/** Loads locales/<language>.js and replaces the English texts of the page. */
function setLanguage(language) {
  if (translated || !LANGUAGES.includes(language)) return;
  translated = true;
  const script = document.createElement("script");
  script.src = `locales/${language}.js`;
  script.onload = () => translate(window.visualDeckTexts);
  document.head.append(script);
}

function translate(texts) {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode, text = node.data.trim();
    if (texts[text]) node.data = node.data.replace(text, () => texts[text]);
  }
  document.querySelectorAll("[placeholder]").forEach((el) => { el.placeholder = texts[el.placeholder] ?? el.placeholder; });
}

// Called by Stream Deck.
window.connectElgatoStreamDeckSocket = (port, uuid, registerEvent, info, actionInfo) => {
  setLanguage(JSON.parse(info).application?.language);
  context = uuid;
  settings = JSON.parse(actionInfo).payload.settings ?? {};
  socket = new WebSocket("ws://127.0.0.1:" + port);
  socket.onopen = () => socket.send(JSON.stringify({ event: registerEvent, uuid }));
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    // The plugin also knows languages that Stream Deck does not offer.
    if (msg.event === "sendToPropertyInspector") setLanguage(msg.payload?.language);
    if (msg.event === "didReceiveSettings") { settings = msg.payload.settings ?? {}; writeInputs(); }
  };
  writeInputs();
};

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-setting]").forEach((el) => {
    el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", save);
  });
});
