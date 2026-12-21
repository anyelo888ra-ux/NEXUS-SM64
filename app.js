const $ = (selector) => document.querySelector(selector);

const input = $("#rom-file");
const result = $("#rom-result");
const dropzone = $("#dropzone");
const launcher = $("#launcher");
const player = $("#player-shell");
const footer = $("#site-footer");
const siteHeader = $("#site-header");
const modal = $("#modal-backdrop");
const modalTitle = $("#modal-title");
const modalContent = $("#modal-content");
const coreFrame = $("#n64-core-frame");
const corePlaceholder = $(".core-placeholder");
const touchControls = $("#touch-controls");
const touchButton = $("#touch-button");

let selectedRom = null;
let coreReady = false;
let coreLoading = false;
let coreStarted = false;
let captureControl = null;
const defaultControlKeys = { ArrowUp:"Mapping_Up", ArrowDown:"Mapping_Down", ArrowLeft:"Mapping_Left", ArrowRight:"Mapping_Right", w:"Mapping_Up", s:"Mapping_Down", a:"Mapping_Left", d:"Mapping_Right", j:"Mapping_Action_A", k:"Mapping_Action_B", Enter:"Mapping_Action_Start", u:"Mapping_Action_Z", q:"Mapping_Action_L", e:"Mapping_Action_R", i:"Mapping_Action_CUP", m:"Mapping_Action_CDOWN", n:"Mapping_Action_CLEFT", o:"Mapping_Action_CRIGHT" };
function getKeyMap() { try { return JSON.parse(localStorage.getItem("nexus-sm64-keymap") || "{}"); } catch (_) { return {}; } }
function isMappedKey(key) { const map = getKeyMap(); return !!(map[key] || map[String(key).toLowerCase()] || defaultControlKeys[key] || defaultControlKeys[String(key).toLowerCase()]); }
function sendCoreMessage(message) { if (coreFrame?.contentWindow) coreFrame.contentWindow.postMessage(message, "*"); }
function sendControl(control, down) { sendCoreMessage({ type: "N64_INPUT_CONTROL", control, down }); }
function setTouchControls(enabled) { if (touchControls) touchControls.hidden = !enabled; if (touchButton) touchButton.classList.toggle("active", enabled); localStorage.setItem("nexus-sm64-touch", enabled ? "true" : "false"); }

function report(message, state = "") {
  if (!result) return;
  result.className = "result " + state;
  const label = result.querySelector("span:last-child");
  if (label) label.textContent = message;
}

function setPlayerVisible(visible) {
  launcher.hidden = visible;
  player.hidden = !visible;
  footer.hidden = visible;
  siteHeader.hidden = visible;
  document.body.classList.toggle("player-active", visible);
  if (visible) {
    history.replaceState(null, "", location.pathname + "#player");
  } else {
    history.replaceState(null, "", location.pathname + "#start");
    closeModal();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    resetCore();
    selectedRom = null;
  }
}

function normalizeRom(bytes, format) {
  const normalized = bytes.slice();
  if (format === "V64 (byte-swapped)") {
    for (let i = 0; i + 1 < normalized.length; i += 2) {
      [normalized[i], normalized[i + 1]] = [normalized[i + 1], normalized[i]];
    }
  } else if (format === "N64 (little-endian)") {
    for (let i = 0; i + 3 < normalized.length; i += 4) {
      const a = normalized[i], b = normalized[i + 1];
      normalized[i] = normalized[i + 3];
      normalized[i + 1] = normalized[i + 2];
      normalized[i + 2] = b;
      normalized[i + 3] = a;
    }
  }
  return normalized;
}

function startCore() {
  if (coreStarted || !coreFrame) return;
  coreStarted = true;
  coreReady = false;
  coreLoading = false;
  corePlaceholder.hidden = false;
  $("#graphics-status").textContent = "DESCARGANDO NÚCLEO N64 WASM…";
  corePlaceholder.querySelector(".core-status").textContent = "INICIANDO NÚCLEO N64 · WEBASSEMBLY";
  coreFrame.src = "./core/index.html?session=" + Date.now();
}

function resetCore() {
  coreReady = false;
  coreLoading = false;
  coreStarted = false;
  if (coreFrame) coreFrame.src = "about:blank";
  if (corePlaceholder) corePlaceholder.hidden = false;
  const status = $("#graphics-status");
  if (status) status.textContent = "N64 WASM: esperando…";
}

function loadRomInCore() {
  if (!selectedRom || !coreReady || coreLoading || !coreFrame?.contentWindow) return;
  try {
    const payload = selectedRom.data.buffer.slice(
      selectedRom.data.byteOffset,
      selectedRom.data.byteOffset + selectedRom.data.byteLength
    );
    coreLoading = true;
    $("#graphics-status").textContent = "CARGANDO ROM EN EL NÚCLEO…";
    corePlaceholder.querySelector(".core-status").textContent = "ROM ENVIÁNDOSE AL NÚCLEO LOCAL";
    coreFrame.contentWindow.postMessage({
      type: "N64_LOAD_ROM",
      name: selectedRom.name,
      buffer: payload
    }, "*", [payload]);
  } catch (error) {
    coreLoading = false;
    $("#graphics-status").textContent = "ERROR AL ENVIAR LA ROM";
    report("No se pudo enviar la ROM al núcleo: " + (error?.message || "error desconocido"), "warn");
  }
}

async function inspectRom(file) {
  if (!file) return;
  const extension = file.name.toLowerCase().split(".").pop();
  if (!["z64", "n64", "v64"].includes(extension)) {
    report("Formato no reconocido. Selecciona .z64, .n64 o .v64.", "warn");
    return;
  }
  if (file.size < 0x40) {
    report("El archivo es demasiado pequeño: falta una cabecera N64 completa.", "warn");
    return;
  }

  report("Leyendo la ROM local " + file.name + "…");
  try {
    const raw = new Uint8Array(await file.arrayBuffer());
    const header = raw.slice(0, 0x40);
    const magic = [...header.slice(0, 4)]
      .map(value => value.toString(16).padStart(2, "0"))
      .join(" ").toUpperCase();

    const formats = {
      "80 37 12 40": "Z64 (big-endian)",
      "37 80 40 12": "V64 (byte-swapped)",
      "40 12 37 80": "N64 (little-endian)"
    };
    const format = formats[magic];
    if (!format) {
      report("La cabecera no coincide con una ROM N64 sin comprimir. Firma detectada: " + magic + ".", "warn");
      return;
    }

    const normalized = normalizeRom(raw, format);
    const title = new TextDecoder("ascii")
      .decode(normalized.slice(0x20, 0x34))
      .replace(/[\x00-\x1f]/g, "")
      .trim() || "Título no identificado";
    const sizeMb = (file.size / 1048576).toFixed(2);
    const isSm64 = /SUPER\s*MARIO\s*64/i.test(title);

    selectedRom = { name: file.name, size: file.size, format, title, isSm64, data: normalized };
    $("#loaded-rom-name").textContent = file.name;
    $("#session-rom-name").textContent = title + " · " + format + " · " + sizeMb + " MB";
    report(file.name + " · " + sizeMb + " MB · " + format + ". " +
      (isSm64 ? "Cabecera compatible con Super Mario 64." : "ROM N64 reconocida.") +
      " Preparando el motor.", "good");

    setPlayerVisible(true);
    startCore();
    loadRomInCore();
  } catch (error) {
    report("No se pudo leer la ROM: " + (error?.message || "error desconocido"), "warn");
  }
}

input?.addEventListener("change", () => {
  const file = input.files?.[0];
  if (file) inspectRom(file);
  input.value = "";
});

["dragenter", "dragover"].forEach(name => dropzone?.addEventListener(name, event => {
  event.preventDefault();
  dropzone.classList.add("drag");
}));
["dragleave", "drop"].forEach(name => dropzone?.addEventListener(name, event => {
  event.preventDefault();
  dropzone.classList.remove("drag");
}));
dropzone?.addEventListener("drop", event => {
  const file = event.dataTransfer?.files?.[0];
  if (file) inspectRom(file);
});

window.addEventListener("message", event => {
  if (!coreFrame || event.source !== coreFrame.contentWindow) return;
  const data = event.data || {};
  if (data.type === "N64_CORE_READY") {
    coreReady = true;
    $("#graphics-status").textContent = "NÚCLEO N64 WASM LISTO";
    corePlaceholder.querySelector(".core-status").textContent = "NÚCLEO N64 INICIADO · CARGANDO ROM";
    loadRomInCore();
  } else if (data.type === "N64_ROM_STARTED") {
    coreLoading = false;
    corePlaceholder.hidden = true;
    $("#graphics-status").textContent = "N64 WASM ACTIVO · " + (data.name || "ROM EN EJECUCIÓN");
    report("Núcleo N64 iniciado correctamente. " + (data.name || "ROM cargada") + ".", "good");
  } else if (data.type === "N64_ROM_ERROR" || data.type === "N64_CORE_ERROR") {
    coreLoading = false;
    const message = data.message || "No se pudo iniciar el núcleo.";
    $("#graphics-status").textContent = "ERROR DEL NÚCLEO N64";
    corePlaceholder.querySelector(".core-status").textContent = "ERROR AL INICIAR EL NÚCLEO";
    report(message, "warn");
  }
});

function openModal(kind) {
  modal.hidden = false;
  if (kind === "controls") {
    modalTitle.textContent = "Controles";
    const controls = [["Mapping_Up","Arriba"],["Mapping_Down","Abajo"],["Mapping_Left","Izquierda"],["Mapping_Right","Derecha"],["Mapping_Action_A","Botón A"],["Mapping_Action_B","Botón B"],["Mapping_Action_Start","Start"],["Mapping_Action_Z","Z"],["Mapping_Action_L","L"],["Mapping_Action_R","R"],["Mapping_Action_CUP","C arriba"],["Mapping_Action_CDOWN","C abajo"],["Mapping_Action_CLEFT","C izquierda"],["Mapping_Action_CRIGHT","C derecha"]];
    const map = getKeyMap();
    modalContent.innerHTML = `
      <p class="modal-intro">WASD o flechas para moverte, J/K para A/B, Enter para Start y U para Z. Selecciona una acción y pulsa la nueva tecla para reasignarla.</p>
      <div class="remap-list">${controls.map(([id,label]) => {
        const found = Object.keys(map).find(key => map[key] === id);
        const fallback = Object.keys(defaultControlKeys).find(key => defaultControlKeys[key] === id);
        return `<div class="setting-row"><span>${label}</span><button type="button" class="tool-button remap-key" data-remap="${id}">${found || fallback || "Asignar"}</button></div>`;
      }).join("")}</div>
      <p class="modal-footnote" id="remap-status">Conecta un mando USB/Bluetooth para utilizarlo. La detección del gamepad funciona mientras juegas.</p>`;
    modalContent.querySelectorAll("[data-remap]").forEach(button => button.addEventListener("click", () => {
      captureControl = button.dataset.remap;
      $("#remap-status").textContent = "Pulsa una tecla para asignar " + button.textContent + ".";
    }));
  } else {
    modalTitle.textContent = "Ajustes";
    const renderer = localStorage.getItem("nexus-sm64-renderer") || "auto";
    const audioSync = localStorage.getItem("n64wasm-disableaudiosyncnew") === "false";
    const showFps = localStorage.getItem("n64wasm-showfps") !== "false";
    const mouseMode = localStorage.getItem("n64wasm-mouseMode") === "true";
    const touch = localStorage.getItem("nexus-sm64-touch") === "true";
    modalContent.innerHTML = `
      <p class="modal-intro">Los cambios gráficos se aplican al reiniciar el núcleo. En máquinas virtuales sin aceleración 3D, prueba el renderizador por software; puede ser más lento.</p>
      <label class="setting-label">Renderizador gráfico
        <select id="setting-renderer" class="setting-select"><option value="auto">Automático (Glide)</option><option value="rice">Compatibilidad (Rice)</option><option value="software">Software (Angrylion)</option></select>
      </label>
      <label class="setting-check"><input id="setting-audio-sync" type="checkbox"> Sincronización de audio</label>
      <label class="setting-check"><input id="setting-fps" type="checkbox"> Mostrar FPS</label>
      <label class="setting-check"><input id="setting-mouse" type="checkbox"> Modo ratón (juegos compatibles)</label>
      <label class="setting-check"><input id="setting-touch" type="checkbox"> Activar botones táctiles</label>
      <div class="setting-row"><span>Objetivo del núcleo</span><strong>60 FPS si el dispositivo lo permite</strong></div>
      <div class="setting-row"><span>ROM</span><strong class="setting-file"></strong></div>
      <button type="button" class="tool-button apply-settings" id="apply-settings">Guardar y reiniciar núcleo</button>
      <p class="modal-footnote">La ROM permanece local. Sin aceleración 3D no se pueden garantizar 60 FPS; depende del procesador y del navegador.</p>`;
    modalContent.querySelector("#setting-renderer").value = renderer;
    modalContent.querySelector("#setting-audio-sync").checked = audioSync;
    modalContent.querySelector("#setting-fps").checked = showFps;
    modalContent.querySelector("#setting-mouse").checked = mouseMode;
    modalContent.querySelector("#setting-touch").checked = touch;
    modalContent.querySelector(".setting-file").textContent = selectedRom?.title || selectedRom?.name || "Ninguna";
    modalContent.querySelector("#apply-settings").addEventListener("click", () => {
      const mode = modalContent.querySelector("#setting-renderer").value;
      localStorage.setItem("nexus-sm64-renderer", mode);
      localStorage.setItem("n64wasm-forceAngry", mode === "software" ? "true" : "false");
      localStorage.setItem("n64wasm-ricePlugin", mode === "rice" ? "true" : "false");
      localStorage.setItem("n64wasm-useVBO", mode === "auto" ? "true" : "false");
      localStorage.setItem("n64wasm-disableaudiosyncnew", modalContent.querySelector("#setting-audio-sync").checked ? "false" : "true");
      localStorage.setItem("n64wasm-showfps", modalContent.querySelector("#setting-fps").checked ? "true" : "false");
      localStorage.setItem("n64wasm-mouseMode", modalContent.querySelector("#setting-mouse").checked ? "true" : "false");
      setTouchControls(modalContent.querySelector("#setting-touch").checked);
      closeModal();
      if (selectedRom && coreStarted) {
        coreReady = false; coreLoading = false;
        corePlaceholder.hidden = false;
        corePlaceholder.querySelector(".core-status").textContent = "APLICANDO AJUSTES · REINICIANDO NÚCLEO";
        coreFrame.src = "./core/index.html?session=" + Date.now();
      }
    });
  }
}
function closeModal() { modal.hidden = true; }

$("#controls-button")?.addEventListener("click", () => openModal("controls"));
$("#settings-button")?.addEventListener("click", () => openModal("settings"));
$("#change-rom-button")?.addEventListener("click", () => {
  resetCore();
  selectedRom = null;
  input.click();
});
$("#modal-close")?.addEventListener("click", closeModal);
modal?.addEventListener("click", event => { if (event.target === modal) closeModal(); });
$("#exit-button")?.addEventListener("click", () => setPlayerVisible(false));

$("#fullscreen-button")?.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) await player.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    modal.hidden = false;
    modalTitle.textContent = "Pantalla completa no disponible";
    modalContent.innerHTML = "<p class='modal-intro'>El navegador no permitió activar pantalla completa. Comprueba sus permisos e inténtalo desde el botón.</p>";
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !modal.hidden) { closeModal(); return; }
  if (captureControl) {
    event.preventDefault(); event.stopPropagation();
    const map = getKeyMap();
    Object.keys(map).forEach(key => { if (map[key] === captureControl) delete map[key]; });
    map[event.key] = captureControl;
    localStorage.setItem("nexus-sm64-keymap", JSON.stringify(map));
    captureControl = null; openModal("controls");
    $("#remap-status").textContent = "Asignación guardada.";
    return;
  }
  if (modal.hidden && isMappedKey(event.key) && !/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName || "")) {
    sendCoreMessage({ type: "N64_INPUT_KEY", key: event.key, down: true });
    event.preventDefault();
  }
});
document.addEventListener("keyup", event => {
  if (modal.hidden && isMappedKey(event.key)) {
    sendCoreMessage({ type: "N64_INPUT_KEY", key: event.key, down: false });
    event.preventDefault();
  }
});
touchButton?.addEventListener("click", () => setTouchControls(touchControls?.hidden !== false));
touchControls?.querySelectorAll("[data-control]")?.forEach(button => {
  const control = button.dataset.control;
  const down = event => {
    event.preventDefault();
    if (button.setPointerCapture && event.pointerId !== undefined) {
      try { button.setPointerCapture(event.pointerId); } catch (_) {}
    }
    sendControl(control, true);
    button.classList.add("pressed");
  };
  const up = event => {
    if (event) event.preventDefault();
    sendControl(control, false);
    button.classList.remove("pressed");
  };
  button.addEventListener("pointerdown", down);
  ["pointerup","pointercancel","lostpointercapture"].forEach(name => button.addEventListener(name, up));
});
window.addEventListener("blur", () => {
  touchControls?.querySelectorAll("[data-control].pressed")?.forEach(button => {
    sendControl(button.dataset.control, false);
    button.classList.remove("pressed");
  });
});
setTouchControls(localStorage.getItem("nexus-sm64-touch") === "true");
