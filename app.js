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

function normalizeRom(bytes, format) {
  const normalized = new Uint8Array(bytes.length);

  if (format === "V64 (byte-swapped)") {
    if (bytes.length % 2 !== 0) throw new Error("El tamaño V64 no es múltiplo de 2.");
    for (let i = 0; i < bytes.length; i += 2) {
      normalized[i] = bytes[i + 1];
      normalized[i + 1] = bytes[i];
    }
  } else if (format === "N64 (little-endian)") {
    if (bytes.length % 4 !== 0) throw new Error("El tamaño N64 no es múltiplo de 4.");
    for (let i = 0; i < bytes.length; i += 4) {
      normalized[i] = bytes[i + 3];
      normalized[i + 1] = bytes[i + 2];
      normalized[i + 2] = bytes[i + 1];
      normalized[i + 3] = bytes[i];
    }
  } else {
    normalized.set(bytes);
  }

  return normalized;
}

function readRomHeader(bytes) {
  const title = new TextDecoder("ascii")
    .decode(bytes.slice(0x20, 0x34))
    .replace(/\0/g, "")
    .trim();

  const gameCode = new TextDecoder("ascii")
    .decode(bytes.slice(0x3b, 0x3f))
    .replace(/[^\x20-\x7e]/g, "")
    .trim();

  const countryCode = String.fromCharCode(bytes[0x3e] || 0);
  return { title, gameCode, countryCode };
}

async function inspectRom(file) {
  if (!file) return;

  const extension = file.name.toLowerCase().split(".").pop();
  if (!["z64", "n64", "v64"].includes(extension)) {
    report("Formato no reconocido. Selecciona un archivo .z64, .n64 o .v64.", "warn");
    return;
  }

  if (file.size < 0x1000) {
    report("El archivo es demasiado pequeño para ser una ROM N64 válida.", "warn");
    return;
  }

  report("Leyendo " + file.name + " localmente…");

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const magic = [...bytes.slice(0, 4)]
      .map((value) => value.toString(16).padStart(2, "0"))
      .join(" ")
      .toUpperCase();

    const formats = {
      "80 37 12 40": "Z64 (big-endian)",
      "37 80 40 12": "V64 (byte-swapped)",
      "40 12 37 80": "N64 (little-endian)"
    };

    const format = formats[magic];
    if (!format) {
      report("La extensión parece N64, pero la cabecera no coincide. Firma detectada: " + magic + ".", "warn");
      return;
    }

    const normalized = normalizeRom(bytes, format);
    const header = readRomHeader(normalized);
    const isSm64 = /SUPER\s*MARIO\s*64/i.test(header.title);
    const sizeMb = (file.size / 1048576).toFixed(2);

    selectedRom = {
      name: file.name,
      size: file.size,
      format,
      title: header.title || "Título no identificado",
      gameCode: header.gameCode || "—",
      countryCode: header.countryCode || "—",
      isSm64,
      // The normalized data remains in memory only; it is never uploaded.
      data: normalized
    };

    $("#loaded-rom-name").textContent = file.name;
    $("#session-rom-name").textContent =
      (header.title || file.name) + " · " + format + " · " + sizeMb + " MB";
    $("#graphics-status").textContent = "ROM EN MEMORIA · WEBGL PENDIENTE DEL MOTOR";

    const gameLabel = isSm64
      ? "La cabecera indica Super Mario 64."
      : "ROM N64 reconocida; el título no coincide claramente con Super Mario 64.";

    report(
      file.name + " · " + sizeMb + " MB · " + format + " · " + gameLabel +
      " Abriendo el espacio de juego.",
      "good"
    );

    setPlayerVisible(true);
  } catch (error) {
    report("No se pudo analizar el archivo: " + (error?.message || "error desconocido"), "warn");
  }
}

input?.addEventListener("change", () => inspectRom(input.files?.[0]));

["dragenter", "dragover"].forEach((eventName) => {
  dropzone?.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("drag");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropzone?.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("drag");
  });
});

dropzone?.addEventListener("drop", (event) => {
  const file = event.dataTransfer?.files?.[0];
  if (file) inspectRom(file);
});

function resizePlayer() {
  if (!canvas || player.hidden) return;

  if (!gl) {
    gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance"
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
  status.textContent = "WEBGL ACTIVO · NÚCLEO N64 AÚN NO INTEGRADO";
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
      <p class="modal-intro">Este es el mapeo inicial previsto. Las teclas todavía no mueven al personaje: falta conectar el núcleo de emulación.</p>
      <div class="key-grid">
        <div><kbd>↑ ↓ ← →</kbd><span>Stick / dirección</span></div>
        <div><kbd>Z</kbd><span>Botón Z</span></div>
        <div><kbd>X</kbd><span>Botón A</span></div>
        <div><kbd>C</kbd><span>Botón B</span></div>
        <div><kbd>Enter</kbd><span>Start</span></div>
        <div><kbd>Shift</kbd><span>Botón L</span></div>
      </div>
      <p class="modal-footnote">El soporte de mandos USB/Bluetooth y la reasignación de teclas se añadirán al integrar el motor.</p>`;
  } else {
    modalTitle.textContent = "Ajustes";
    modalContent.innerHTML = `
      <p class="modal-intro">Estado real de esta sesión.</p>
      <div class="setting-row"><span>Renderizador</span><strong class="renderer-value">Comprobando…</strong></div>
      <div class="setting-row"><span>ROM cargada</span><strong class="setting-file"></strong></div>
      <div class="setting-row"><span>Formato</span><strong class="setting-format"></strong></div>
      <div class="setting-row"><span>Escalado, audio y guardados</span><strong>Pendientes del núcleo</strong></div>
      <p class="modal-footnote">No se muestran controles gráficos ficticios. Las opciones aparecerán cuando el motor pueda aplicarlas.</p>`;
    modalContent.querySelector(".renderer-value").textContent = gl ? "WebGL activo" : "No disponible";
    modalContent.querySelector(".setting-file").textContent = selectedRom?.title || selectedRom?.name || "Ninguna";
    modalContent.querySelector(".setting-format").textContent = selectedRom?.format || "—";
  }
}

function closeModal() {
  modal.hidden = true;
}

$("#controls-button")?.addEventListener("click", () => openModal("controls"));
$("#settings-button")?.addEventListener("click", () => openModal("settings"));
$("#modal-close")?.addEventListener("click", closeModal);
modal?.addEventListener("click", (event) => {
  if (event.target === modal) closeModal();
});

$("#exit-button")?.addEventListener("click", () => setPlayerVisible(false));

$("#fullscreen-button")?.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await player.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    modal.hidden = false;
    modalTitle.textContent = "Pantalla completa no disponible";
    modalContent.innerHTML = "<p class='modal-intro'>El navegador no permitió activar pantalla completa. Inténtalo otra vez pulsando directamente el botón.</p>";
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modal.hidden) closeModal();
});
