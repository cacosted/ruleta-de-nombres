// ---------- Estado persistente ----------
// auto        : últimos nombres traídos de YouTube
// fijos       : nombres puestos a mano (o fijados con 📌); se quedan aunque ya no
//               salgan en los comentarios y sobreviven a "Vaciar"
// removidos   : nombres quitados de esta ronda (para no re-agregarlos en el refresco)
// comentarios : { nombre: comentario por el que entró a la ruleta }
const LS = {
  get(key, def) {
    try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
  },
  set(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* sin almacenamiento */ }
  },
};

let auto = LS.get("ruleta_auto", []);
// Los "agregados" de versiones anteriores pasan a ser fijos.
let fijos = LS.get("ruleta_fijos", null) ?? LS.get("ruleta_agregados", []);
let removidos = LS.get("ruleta_removidos", []);
let comentarios = LS.get("ruleta_comentarios", {});

function persist() {
  LS.set("ruleta_auto", auto);
  LS.set("ruleta_fijos", fijos);
  LS.set("ruleta_removidos", removidos);
  LS.set("ruleta_comentarios", comentarios);
}

// Lista final mostrada: (auto ∪ fijos) − removidos, sin repetidos.
function currentNames() {
  const removedSet = new Set(removidos);
  const out = [];
  const seen = new Set();
  for (const n of [...auto, ...fijos]) {
    if (removedSet.has(n) || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

// ---------- Dibujo de la rueda ----------
const canvas = document.getElementById("wheel");
const ctx = canvas.getContext("2d");
const COLORS = ["#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#f78c6b", "#8338ec", "#e07a5f", "#3d5a80"];
const POINTER_ANGLE = -Math.PI / 2; // el puntero apunta hacia arriba
// El canvas tiene el doble de píxeles que su tamaño lógico para verse nítido en modo grabación.
const CANVAS_SCALE = 2;
let rotation = 0;
let spinning = false;
let centerLogo = null; // avatar del canal, se dibuja en el círculo del centro
const CENTER_RADIUS = 46;

// Los segmentos y nombres se dibujan una sola vez en un canvas aparte; en cada
// frame del giro solo se rota esa imagen (redibujar cientos de textos por frame
// bajaba la animación a ~15 fps).
const wheelImage = document.createElement("canvas");
wheelImage.width = canvas.width;
wheelImage.height = canvas.height;
let wheelImageNames = null;

function paintWheelImage(names) {
  const g = wheelImage.getContext("2d");
  const size = wheelImage.width / CANVAS_SCALE;
  const r = size / 2 - 6;
  g.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
  g.clearRect(0, 0, size, size);
  g.translate(size / 2, size / 2);

  if (names.length === 0) {
    g.fillStyle = "#232848";
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#9aa0c8";
    g.font = "16px system-ui";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("Sin nombres todavía", 0, 0);
    return;
  }

  const seg = (Math.PI * 2) / names.length;
  for (let i = 0; i < names.length; i++) {
    const start = i * seg;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, r, start, start + seg);
    g.closePath();
    g.fillStyle = COLORS[i % COLORS.length];
    g.fill();

    // Etiqueta
    g.save();
    g.rotate(start + seg / 2);
    g.textAlign = "right";
    g.textBaseline = "middle";
    g.fillStyle = "#0f1226";
    g.font = `${Math.max(10, Math.min(16, 260 / names.length))}px system-ui`;
    let label = names[i];
    if (label.length > 22) label = label.slice(0, 21) + "…";
    g.fillText(label, r - 12, 0);
    g.restore();
  }
}

function drawWheel() {
  const names = currentNames();
  const key = names.join("\n");
  if (key !== wheelImageNames) {
    paintWheelImage(names);
    wheelImageNames = key;
  }

  const size = canvas.width / CANVAS_SCALE;
  const cx = size / 2, cy = size / 2;
  ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  if (names.length > 0) ctx.rotate(rotation);
  ctx.drawImage(wheelImage, -cx, -cy, size, size);
  ctx.restore();

  if (names.length === 0) return;

  drawCenter(cx, cy);
}

// El centro no gira: el logo del canal queda siempre derecho.
function drawCenter(cx, cy) {
  ctx.beginPath();
  ctx.arc(cx, cy, CENTER_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "#1a1e3a";
  ctx.fill();

  if (centerLogo) {
    ctx.save();
    ctx.clip();
    const d = CENTER_RADIUS * 2;
    ctx.drawImage(centerLogo, cx - CENTER_RADIUS, cy - CENTER_RADIUS, d, d);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, CENTER_RADIUS, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#ffd166";
  ctx.stroke();
}

// ---------- Giro ----------
// La ruleta gira al darle click; el cursor indica cuándo se puede.
function updateSpinnable() {
  canvas.classList.toggle("can-spin", currentNames().length > 0 && !spinning);
}

function spin() {
  const names = currentNames();
  if (spinning || names.length === 0) return;
  spinning = true;
  updateSpinnable();

  const seg = (Math.PI * 2) / names.length;
  const winnerIndex = Math.floor(Math.random() * names.length);

  // Ángulo destino para que el centro del segmento ganador quede bajo el puntero.
  const segCenter = winnerIndex * seg + seg / 2;
  const turns = 6 + Math.floor(Math.random() * 3); // vueltas completas
  const base = rotation % (Math.PI * 2);
  const target = turns * Math.PI * 2 + (POINTER_ANGLE - segCenter);
  // Normalizamos para que siempre gire hacia adelante desde la posición actual.
  const start = base;
  const delta = target - start;

  const duration = 5200;
  let startTime = null;

  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  function frame(now) {
    if (startTime === null) startTime = now;
    const t = Math.min((now - startTime) / duration, 1);
    rotation = start + delta * easeOut(t);
    drawWheel();
    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      spinning = false;
      updateSpinnable();
      announceWinner(names[winnerIndex]);
    }
  }
  requestAnimationFrame(frame);
}

// ---------- Modal ganador ----------
const modal = document.getElementById("modal");
const winnerName = document.getElementById("winner-name");
const winnerComment = document.getElementById("winner-comment");
const showCommentEl = document.getElementById("show-comment");
let lastWinner = null;

showCommentEl.checked = LS.get("ruleta_mostrar_comentario", true);
showCommentEl.addEventListener("change", () => {
  LS.set("ruleta_mostrar_comentario", showCommentEl.checked);
});

// Pone el comentario como texto, con las palabras clave resaltadas.
function fillComment(text) {
  winnerComment.replaceChildren();
  const keywords = configFromInputs().keywords;
  if (keywords.length === 0) { winnerComment.textContent = text; return; }
  const pattern = new RegExp(keywordPattern(keywords).source, "giu");
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    winnerComment.append(text.slice(last, m.index));
    const mark = document.createElement("mark");
    mark.textContent = m[0];
    winnerComment.append(mark);
    last = m.index + m[0].length;
  }
  winnerComment.append(text.slice(last));
}

function announceWinner(name) {
  lastWinner = name;
  winnerName.textContent = name;
  const comment = comentarios[name];
  winnerComment.hidden = !(showCommentEl.checked && comment);
  if (!winnerComment.hidden) fillComment(comment);
  modal.classList.add("show");
  if (window.confettiBurst) window.confettiBurst();
}

function closeModal() { modal.classList.remove("show"); }

document.getElementById("remove-winner").addEventListener("click", () => {
  if (lastWinner) removeName(lastWinner);
  closeModal();
});
document.getElementById("keep-winner").addEventListener("click", closeModal);

// ---------- Manejo de nombres ----------
// Quitar = sacarlo de esta ronda. Los fijos siguen guardados y vuelven con
// "Restaurar quitados"; para borrar un fijo se le quita el 📌.
function removeName(name) {
  if (!removidos.includes(name)) removidos.push(name);
  persist();
  render();
}

// Lo escrito a mano queda fijo: no depende de los comentarios.
function addName(name) {
  name = name.trim();
  if (!name) return;
  removidos = removidos.filter((n) => n !== name);
  if (!fijos.includes(name)) fijos.push(name);
  persist();
  render();
}

function toggleFijo(name) {
  if (fijos.includes(name)) {
    fijos = fijos.filter((n) => n !== name);
    if (!auto.includes(name)) delete comentarios[name];
  } else {
    fijos.push(name);
  }
  persist();
  render();
}

// ---------- Render del panel + rueda ----------
const namesEl = document.getElementById("names");
const countEl = document.getElementById("count");

function render() {
  const names = currentNames();
  countEl.textContent = names.length;
  namesEl.innerHTML = "";
  for (const n of names) {
    const fijo = fijos.includes(n);
    const li = document.createElement("li");
    li.classList.toggle("fijo", fijo);
    const span = document.createElement("span");
    span.className = "name";
    span.textContent = n;
    if (comentarios[n]) span.title = comentarios[n];
    const pin = document.createElement("button");
    pin.className = "pin";
    pin.textContent = "📌";
    pin.title = fijo
      ? "Fijo: se queda aunque no salga en los comentarios. Click para dejar de fijarlo"
      : "Fijar: que se quede aunque ya no salga en los comentarios";
    pin.setAttribute("aria-pressed", String(fijo));
    pin.addEventListener("click", () => toggleFijo(n));
    const rm = document.createElement("button");
    rm.className = "rm";
    rm.textContent = "✕";
    rm.title = fijo ? "Quitar de esta ronda (vuelve con Restaurar quitados)" : "Quitar";
    rm.addEventListener("click", () => removeName(n));
    li.append(span, pin, rm);
    namesEl.appendChild(li);
  }
  updateSpinnable();
  drawWheel();
}

// ---------- Config + refresco desde YouTube ----------
const videosEl = document.getElementById("videos");
const keywordsEl = document.getElementById("keywords");
const statusEl = document.getElementById("status");

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle("error", isError);
}

const channelEl = document.getElementById("channel");
const videoCountEl = document.getElementById("video-count");
const modeVideosEl = document.getElementById("mode-videos");
const modeChannelEl = document.getElementById("mode-channel");

const DEFAULT_CONFIG = {
  mode: "channel",
  videos: DEFAULT_VIDEOS,
  channel: DEFAULT_CHANNEL,
  count: 5,
  keywords: DEFAULT_KEYWORDS,
};

function selectedMode() {
  return document.querySelector('input[name="mode"]:checked').value;
}

function showMode(mode) {
  modeVideosEl.hidden = mode !== "videos";
  modeChannelEl.hidden = mode !== "channel";
}

function loadConfig() {
  const cfg = { ...DEFAULT_CONFIG, ...LS.get("ruleta_config", {}) };
  document.querySelector(`input[name="mode"][value="${cfg.mode}"]`).checked = true;
  showMode(cfg.mode);
  videosEl.value = cfg.videos.join("\n");
  channelEl.value = cfg.channel;
  videoCountEl.value = String(cfg.count);
  keywordsEl.value = cfg.keywords.join(", ");
}

async function resolveVideos(cfg) {
  if (cfg.mode === "channel") return fetchLatestVideoIds(cfg.channel, cfg.count);
  return cfg.videos;
}

// ---------- Subtítulo editable ----------
// Se edita con click directo en el encabezado; vacío vuelve al mensaje por defecto.
const DEFAULT_SUBTITLE = "¡Suscríbete y comenta para salir en la próxima ruleta!";
const subtitleEl = document.getElementById("subtitle");
subtitleEl.textContent = LS.get("ruleta_subtitle", DEFAULT_SUBTITLE);

subtitleEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation(); // que Esc no saque del modo grabación
    subtitleEl.blur();
  }
});
subtitleEl.addEventListener("blur", () => {
  const text = subtitleEl.textContent.trim() || DEFAULT_SUBTITLE;
  subtitleEl.textContent = text;
  LS.set("ruleta_subtitle", text);
});

// ---------- Canal (youtuber) en el encabezado ----------
const channelTitleEl = document.getElementById("channel-title");
const channelIconEl = document.getElementById("channel-icon");

async function loadChannel(videos) {
  if (videos.length === 0) return;
  try {
    const data = await fetchChannelInfo(videos[0]);
    if (!data?.title) return;
    channelTitleEl.textContent = `Ruleta de ${data.title}`;
    document.title = `Ruleta de ${data.title}`;
    if (data.avatar) {
      const img = document.createElement("img");
      // yt3.ggpht.com puede rechazar la imagen si recibe el referer de localhost.
      img.referrerPolicy = "no-referrer";
      img.alt = data.title;
      // Si aun así no carga (bloqueador, red), se queda el ícono por defecto.
      img.addEventListener("load", () => {
        channelIconEl.replaceChildren(img);
        centerLogo = img;
        drawWheel();
      });
      img.src = data.avatar;
    }
  } catch {
    /* dejamos el encabezado por defecto si falla */
  }
}

function configFromInputs() {
  return {
    mode: selectedMode(),
    videos: videosEl.value.split("\n").map((s) => s.trim()).filter(Boolean),
    channel: channelEl.value.trim(),
    count: Number(videoCountEl.value),
    keywords: keywordsEl.value.split(",").map((s) => s.trim()).filter(Boolean),
  };
}

function saveConfig() {
  LS.set("ruleta_config", configFromInputs());
  setStatus("Config guardada ✓");
}

async function refreshFromYouTube() {
  setStatus("Consultando YouTube… (puede tardar unos segundos)");
  refreshBtn.disabled = true;
  try {
    saveConfig();
    const cfg = configFromInputs();
    const videos = await resolveVideos(cfg);
    const encontrados = await collectUsernames(videos, cfg.keywords);
    const nombres = encontrados.map((e) => e.name);

    const nuevos = nombres.filter(
      (n) => !auto.includes(n) && !fijos.includes(n) && !removidos.includes(n)
    ).length;

    // Los fijos conservan su comentario aunque ya no salgan en YouTube.
    const conservados = Object.fromEntries(
      fijos.filter((n) => comentarios[n]).map((n) => [n, comentarios[n]])
    );
    comentarios = { ...conservados };
    for (const e of encontrados) comentarios[e.name] = e.comment;
    auto = nombres;
    persist();
    render();
    loadChannel(videos);
    setStatus(
      `Traídos ${nombres.length} nombres de ${videos.length} videos · ${nuevos} nuevos añadidos ✓`
    );
  } catch (e) {
    setStatus("Error: " + e.message, true);
  } finally {
    refreshBtn.disabled = false;
  }
}

// ---------- Modo grabación ----------
// Oculta paneles y centra la ruleta para capturar pantalla limpia.
function setRecordMode(on) {
  document.body.classList.toggle("record-mode", on);
  LS.set("ruleta_record_mode", on);
}

document.getElementById("record-toggle").addEventListener("click", () => {
  setRecordMode(!document.body.classList.contains("record-mode"));
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.classList.contains("show")) setRecordMode(false);
});

// ---------- Wiring de botones ----------
const refreshBtn = document.getElementById("refresh");
document.getElementById("add-btn").addEventListener("click", () => {
  addName(document.getElementById("add-name").value);
  document.getElementById("add-name").value = "";
});
document.getElementById("add-name").addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("add-btn").click();
});
document.getElementById("restore-btn").addEventListener("click", () => {
  removidos = [];
  persist();
  render();
  setStatus("Se restauraron los nombres quitados.");
});
document.getElementById("clear-btn").addEventListener("click", () => {
  const msg = fijos.length
    ? `¿Vaciar los nombres de YouTube? Los ${fijos.length} fijos (📌) se quedan.`
    : "¿Vaciar toda la lista?";
  if (!confirm(msg)) return;
  auto = []; removidos = [];
  comentarios = Object.fromEntries(
    fijos.filter((n) => comentarios[n]).map((n) => [n, comentarios[n]])
  );
  persist();
  render();
});
document.getElementById("save-cfg").addEventListener("click", saveConfig);
for (const input of document.querySelectorAll('input[name="mode"]')) {
  input.addEventListener("change", () => showMode(selectedMode()));
}
refreshBtn.addEventListener("click", refreshFromYouTube);
canvas.addEventListener("click", spin);
canvas.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  if (modal.classList.contains("show")) return;
  e.preventDefault();
  spin();
});

// ---------- Init ----------
loadConfig();
setRecordMode(LS.get("ruleta_record_mode", false));
resolveVideos(configFromInputs()).then(loadChannel, () => {});
render();
