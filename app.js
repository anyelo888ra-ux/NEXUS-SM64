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
const canvas = $("#gl-canvas");

let selectedRom = null;
let gl = null;
let resizeObserver = null;

function report(message, state = "") {
  if (!result) return;
  result.className = "result " + state;
  result.querySelector("span:last-child").textContent = message;
}

function setPlayerVisible(visible) {
  launcher.hidden = visible;
  player.hidden = !visible;
  footer.hidden = visible;
  siteHeader.hidden = visible;
  document.body.classList.toggle("player-active", visible);
  if (visible) {
    history.replaceState(null, "", location.pathname + "#player");
    requestAnimationFrame(resizePlayer);
  } else {
    history.replaceState(null, "", location.pathname + "#start");
    closeModal();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
}

function normalizeHeader(header, format) {
  const normalized = header.slice();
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

  report("Leyendo únicamente la cabecera de " + file.name + "…");
  try {
    const header = new Uint8Array(await file.slice(0, 0x40).arrayBuffer());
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

    const normalized = normalizeHeader(header, format);
    const title = new TextDecoder("ascii")
      .decode(normalized.slice(0x20, 0x34))
      .replace(/[\x00-\x1f]/g, "")
      .trim() || "Título no identificado";
    const sizeMb = (file.size / 1048576).toFixed(2);
    const isSm64 = /SUPER\s*MARIO\s*64/i.test(title);

    selectedRom = { file, name: file.name, size: file.size, format, title, isSm64 };
    $("#loaded-rom-name").textContent = file.name;
    $("#session-rom-name").textContent = title + " · " + format + " · " + sizeMb + " MB";
    $("#graphics-status").textContent = "CABECERA N64 RECONOCIDA · MOTOR PENDIENTE";

    const hint = isSm64
      ? "El texto de cabecera coincide con Super Mario 64."
      : "ROM N64 reconocida; el texto de cabecera no identifica claramente Super Mario 64.";
    report(file.name + " · " + sizeMb + " MB · " + format + ". " + hint + " Abriendo la pantalla de juego.", "good");
    setPlayerVisible(true);
  } catch (error) {
    report("No se pudo analizar la cabecera: " + (error?.message || "error desconocido"), "warn");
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

function resizePlayer() {
  if (!canvas || player.hidden) return;
  if (!gl) {
    gl = canvas.getContext("webgl", {
      alpha: false, antialias: true, powerPreference: "high-performance"
    });
  }
  const status = $("#graphics-status");
  if (!gl) {
    status.textContent = "WEBGL NO DISPONIBLE EN ESTE NAVEGADOR";
    return;
  }
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.floor(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.floor(canvas.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  gl.viewport(0, 0, width, height);
  gl.clearColor(0.018, 0.035, 0.065, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  status.textContent = "WEBGL ACTIVO · NÚCLEO N64 NO INTEGRADO";
}
window.addEventListener("resize", resizePlayer);
document.addEventListener("fullscreenchange", resizePlayer);
if ("ResizeObserver" in window && player) {
  resizeObserver = new ResizeObserver(resizePlayer);
  resizeObserver.observe(player);
}

function openModal(kind) {
  modal.hidden = false;
  if (kind === "controls") {
    modalTitle.textContent = "Controles";
    modalContent.innerHTML = `
      <p class="modal-intro">Distribución prevista. Las teclas todavía no controlan el juego porque falta integrar el núcleo N64.</p>
      <div class="key-grid">
        <div><kbd>↑ ↓ ← →</kbd><span>Stick / dirección</span></div>
        <div><kbd>Z</kbd><span>Botón Z</span></div>
        <div><kbd>X</kbd><span>Botón A</span></div>
        <div><kbd>C</kbd><span>Botón B</span></div>
        <div><kbd>Enter</kbd><span>Start</span></div>
        <div><kbd>Shift</kbd><span>Botón L</span></div>
      </div>
      <p class="modal-footnote">El soporte de mandos y la reasignación de teclas se conectarán al motor.</p>`;
  } else {
    modalTitle.textContent = "Ajustes";
    modalContent.innerHTML = `
      <p class="modal-intro">Estado real de esta sesión.</p>
      <div class="setting-row"><span>Renderizador</span><strong class="renderer-value"></strong></div>
      <div class="setting-row"><span>ROM cargada</span><strong class="setting-file"></strong></div>
      <div class="setting-row"><span>Formato</span><strong class="setting-format"></strong></div>
      <div class="setting-row"><span>Escalado, audio y guardados</span><strong>Pendientes del núcleo</strong></div>
      <p class="modal-footnote">No mostramos opciones gráficas ficticias. Se activarán cuando el motor pueda aplicarlas.</p>`;
    modalContent.querySelector(".renderer-value").textContent = gl ? "WebGL activo" : "No disponible";
    modalContent.querySelector(".setting-file").textContent = selectedRom?.title || selectedRom?.name || "Ninguna";
    modalContent.querySelector(".setting-format").textContent = selectedRom?.format || "—";
  }
}

function closeModal() { modal.hidden = true; }

$("#controls-button")?.addEventListener("click", () => openModal("controls"));
$("#settings-button")?.addEventListener("click", () => openModal("settings"));
$("#change-rom-button")?.addEventListener("click", () => input.click());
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
  if (event.key === "Escape" && !modal.hidden) closeModal();
});
