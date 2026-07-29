// ---------- Estado persistente ----------
// auto      : últimos nombres traídos de YouTube
// agregados : nombres añadidos a mano
// removidos : nombres quitados a mano (para no re-agregarlos en el refresco)
const LS = {
  get(key, def) {
    try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
  },
  set(key, val) { localStorage.setItem(key, JSON.stringify(val)); },
};

let auto = LS.get("ruleta_auto", []);
let agregados = LS.get("ruleta_agregados", []);
let removidos = LS.get("ruleta_removidos", []);

function persist() {
  LS.set("ruleta_auto", auto);
  LS.set("ruleta_agregados", agregados);
  LS.set("ruleta_removidos", removidos);
}

// Lista final mostrada: (auto ∪ agregados) − removidos, sin repetidos.
function currentNames() {
  const removedSet = new Set(removidos);
  const out = [];
  const seen = new Set();
  for (const n of [...auto, ...agregados]) {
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
let rotation = 0;
let spinning = false;

function drawWheel() {
  const names = currentNames();
  const size = canvas.width;
  const cx = size / 2, cy = size / 2, r = size / 2 - 6;
  ctx.clearRect(0, 0, size, size);

  if (names.length === 0) {
    ctx.fillStyle = "#232848";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#9aa0c8";
    ctx.font = "16px system-ui";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("Sin nombres todavía", cx, cy);
    return;
  }

  const seg = (Math.PI * 2) / names.length;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  for (let i = 0; i < names.length; i++) {
    const start = i * seg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, start, start + seg);
    ctx.closePath();
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.fill();

    // Etiqueta
    ctx.save();
    ctx.rotate(start + seg / 2);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#0f1226";
    ctx.font = `${Math.max(10, Math.min(16, 260 / names.length))}px system-ui`;
    let label = names[i];
    if (label.length > 22) label = label.slice(0, 21) + "…";
    ctx.fillText(label, r - 12, 0);
    ctx.restore();
  }
  ctx.restore();

  // Centro
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fillStyle = "#1a1e3a";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ffd166";
  ctx.stroke();
}

// ---------- Giro ----------
function spin() {
  const names = currentNames();
  if (spinning || names.length === 0) return;
  spinning = true;
  spinBtn.disabled = true;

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
      spinBtn.disabled = false;
      announceWinner(names[winnerIndex]);
    }
  }
  requestAnimationFrame(frame);
}

// ---------- Modal ganador ----------
const modal = document.getElementById("modal");
const winnerName = document.getElementById("winner-name");
let lastWinner = null;

function announceWinner(name) {
  lastWinner = name;
  winnerName.textContent = name;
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
function removeName(name) {
  // Si vino de auto, lo mandamos a "removidos" para que no reaparezca al refrescar.
  if (auto.includes(name) && !removidos.includes(name)) removidos.push(name);
  agregados = agregados.filter((n) => n !== name);
  persist();
  render();
}

function addName(name) {
  name = name.trim();
  if (!name) return;
  // Quitarlo de removidos si estaba, y agregarlo si no existe ya.
  removidos = removidos.filter((n) => n !== name);
  if (!auto.includes(name) && !agregados.includes(name)) agregados.push(name);
  persist();
  render();
}

// ---------- Render del panel + rueda ----------
const namesEl = document.getElementById("names");
const countEl = document.getElementById("count");
const spinBtn = document.getElementById("spin");

function render() {
  const names = currentNames();
  countEl.textContent = names.length;
  namesEl.innerHTML = "";
  for (const n of names) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = n;
    const rm = document.createElement("button");
    rm.className = "rm";
    rm.textContent = "✕";
    rm.title = "Quitar";
    rm.addEventListener("click", () => removeName(n));
    li.appendChild(span);
    li.appendChild(rm);
    namesEl.appendChild(li);
  }
  spinBtn.disabled = names.length === 0 || spinning;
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

async function loadConfig() {
  try {
    const res = await fetch("/api/config");
    const cfg = await res.json();
    videosEl.value = (cfg.videos || []).join("\n");
    keywordsEl.value = (cfg.keywords || []).join(", ");
  } catch {
    setStatus("No se pudo cargar la config (¿está corriendo ruleta_server.py?)", true);
  }
}

// ---------- Canal (youtuber) en el encabezado ----------
const channelTitleEl = document.getElementById("channel-title");
const channelIconEl = document.getElementById("channel-icon");

async function loadChannel() {
  try {
    const res = await fetch("/api/canal");
    const data = await res.json();
    if (!res.ok || data.error || !data.title) return;
    channelTitleEl.textContent = `Ruleta de ${data.title}`;
    document.title = `Ruleta de ${data.title}`;
    if (data.avatar) {
      channelIconEl.innerHTML = "";
      const img = document.createElement("img");
      img.src = data.avatar;
      img.alt = data.title;
      channelIconEl.appendChild(img);
    }
  } catch {
    /* dejamos el encabezado por defecto si falla */
  }
}

function configFromInputs() {
  return {
    videos: videosEl.value.split("\n").map((s) => s.trim()).filter(Boolean),
    keywords: keywordsEl.value.split(",").map((s) => s.trim()).filter(Boolean),
  };
}

async function saveConfig() {
  const res = await fetch("/api/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(configFromInputs()),
  });
  await res.json();
  setStatus("Config guardada ✓");
}

async function refreshFromYouTube() {
  setStatus("Consultando YouTube… (puede tardar unos segundos)");
  refreshBtn.disabled = true;
  try {
    await saveConfig(); // guarda lo que esté en los inputs antes de consultar
    const res = await fetch("/api/nombres");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Error desconocido");

    const nuevos = data.nombres.filter(
      (n) => !auto.includes(n) && !agregados.includes(n) && !removidos.includes(n)
    ).length;

    auto = data.nombres;
    persist();
    render();
    loadChannel(); // el canal puede haber cambiado si editaron los videos
    setStatus(`Traídos ${data.total} nombres de YouTube · ${nuevos} nuevos añadidos ✓`);
  } catch (e) {
    setStatus("Error: " + e.message, true);
  } finally {
    refreshBtn.disabled = false;
  }
}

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
  if (!confirm("¿Vaciar toda la lista (auto + manuales)?")) return;
  auto = []; agregados = []; removidos = [];
  persist();
  render();
});
document.getElementById("save-cfg").addEventListener("click", saveConfig);
refreshBtn.addEventListener("click", refreshFromYouTube);
spinBtn.addEventListener("click", spin);

// ---------- Init ----------
loadConfig();
loadChannel();
render();
