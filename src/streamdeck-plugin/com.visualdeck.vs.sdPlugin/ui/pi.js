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

// Called by Stream Deck.
window.connectElgatoStreamDeckSocket = (port, uuid, registerEvent, _info, actionInfo) => {
  context = uuid;
  settings = JSON.parse(actionInfo).payload.settings ?? {};
  socket = new WebSocket("ws://127.0.0.1:" + port);
  socket.onopen = () => socket.send(JSON.stringify({ event: registerEvent, uuid }));
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.event === "didReceiveSettings") { settings = msg.payload.settings ?? {}; writeInputs(); }
  };
  writeInputs();
};

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-setting]").forEach((el) => {
    el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", save);
  });
});
