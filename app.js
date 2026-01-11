const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTzvTXN5DLTClf_flhyEPVUvNO-1bFjKN6ju5ZLg9vrFg9A0r_WDVW-VVetws2dvUAUpK1vfNctun28/pub?gid=1619687385&single=true&output=csv";
const PROXY_PREFIX = "https://api.allorigins.win/raw?url=";

const metaEl = document.getElementById("meta");
const progressTextEl = document.getElementById("progressText");
const progressFillEl = document.getElementById("progressFill");
const unitGridEl = document.getElementById("unitGrid");
const warningEl = document.getElementById("warning");
const cardsEl = document.getElementById("cards");

const draw1Btn = document.getElementById("draw1");
const draw5Btn = document.getElementById("draw5");

let allRows = [];
let publishedRows = [];

function parseCSV(text) {
  const rows = [];
  let i = 0, field = "", row = [], inQuotes = false;

  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    } else {
      if (c === '"') { inQuotes = true; i++; continue; }
      if (c === ",") { row.push(field); field = ""; i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      field += c; i++; continue;
    }
  }
  row.push(field);
  rows.push(row);
  return rows;
}

function toObjects(matrix) {
  const header = matrix[0].map(h => (h || "").trim());
  const objs = [];
  for (let r = 1; r < matrix.length; r++) {
    const line = matrix[r];
    if (!line || line.every(v => (v || "").trim() === "")) continue;
    const obj = {};
    for (let c = 0; c < header.length; c++) obj[header[c]] = (line[c] ?? "").trim();
    objs.push(obj);
  }
  return objs;
}

async function fetchText(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

async function loadData() {
  warningEl.style.display = "none";

  let csvText = "";
  try {
    csvText = await fetchText(CSV_URL);
  } catch (e1) {
    csvText = await fetchText(PROXY_PREFIX + encodeURIComponent(CSV_URL));
    warningEl.textContent = "직접 로딩이 막혀서(보안/CORS) 공개 프록시로 불러왔습니다. 작동은 정상입니다.";
    warningEl.style.display = "block";
  }

  const matrix = parseCSV(csvText);
  allRows = toObjects(matrix);
  publishedRows = allRows.filter(r => (r.status || "").toLowerCase() === "published");

  const total = allRows.length;
  const pub = publishedRows.length;
  metaEl.textContent = `진행률: published ${pub} / 전체 ${total}`;
  progressTextEl.textContent = `Progress: published ${pub} / total ${total}`;
progressFillEl.style.width = total === 0 ? "0%" : `${Math.round((pub / total) * 100)}%`;
}

function pickRandom(pool, n) {
  const copy = pool.slice();
  const picked = [];
  while (copy.length && picked.length < n) {
    const idx = Math.floor(Math.random() * copy.length);
    picked.push(copy.splice(idx, 1)[0]);
  }
  return picked;
}

function escapeHTML(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"
  }[c]));
}

function makeLink(label, url) {
  if (!url) return "";
  return `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

function render(items) {
  cardsEl.innerHTML = "";
  if (!items.length) return;

  for (const r of items) {
    const title = r.title || "(untitled)";
    const unit = r.unit_code || "";
    const diff = r.difficulty || "";
    const q = r.question || "";
    const a = r.answer || "";

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="title">${escapeHTML(title)}</div>
      <div class="small">${escapeHTML(unit)} | ${escapeHTML(diff)}</div>
      <div><strong>Q.</strong> ${escapeHTML(q)}</div>
      <div class="a"><strong>A.</strong> ${escapeHTML(a)}</div>
      <div style="margin-top:10px;">
        <button class="toggle">정답 보기</button>
      </div>
      <div style="margin-top:10px;">


        ${makeLink("YouTube", r.youtube_url)}
        ${makeLink("Web", r.webpage_url)}
        ${makeLink("Notion", r.notion_url)}
        ${makeLink("Related YouTube", r.related_youtube || r.related_youtube_url)}
      </div>
    `;
// YouTube thumbnail preview (safe version)
if (r.youtube_url) {
  const thumbWrap = document.createElement("div");
  thumbWrap.style.marginTop = "10px";

  const link = document.createElement("a");
  link.href = r.youtube_url;
  link.target = "_blank";
  link.rel = "noopener";

  const img = document.createElement("img");
  img.src = `https://img.youtube.com/vi/${getYouTubeId(r.youtube_url)}/hqdefault.jpg`;
  img.style.width = "100%";
  img.style.borderRadius = "12px";

  link.appendChild(img);
  thumbWrap.appendChild(link);
  card.appendChild(thumbWrap);
}

    const btn = card.querySelector(".toggle");
    const ans = card.querySelector(".a");
    btn.addEventListener("click", () => {
      const open = ans.style.display === "block";
      ans.style.display = open ? "none" : "block";
      btn.textContent = open ? "정답 보기" : "정답 숨기기";
    });

    cardsEl.appendChild(card);
  }
}
function getYouTubeId(url) {
  if (!url) return "";
  try {
    const u = new URL(url);

    // youtu.be/VIDEO_ID
    if (u.hostname.includes("youtu.be")) return u.pathname.replace("/", "");

    // youtube.com/watch?v=VIDEO_ID
    const v = u.searchParams.get("v");
    if (v) return v;

    // youtube.com/embed/VIDEO_ID
    const m = u.pathname.match(/\/embed\/([^/?]+)/);
    if (m) return m[1];

    // youtube.com/shorts/VIDEO_ID
    const s = u.pathname.match(/\/shorts\/([^/?]+)/);
    if (s) return s[1];
  } catch (e) {
    const m =
      url.match(/[?&]v=([^&]+)/) ||
      url.match(/youtu\.be\/([^?&/]+)/) ||
      url.match(/\/embed\/([^?&/]+)/) ||
      url.match(/\/shorts\/([^?&/]+)/);
    if (m) return m[1];
  }
  return "";
}

draw1Btn.addEventListener("click", () => render(pickRandom(publishedRows, 1)));
draw5Btn.addEventListener("click", () => render(pickRandom(publishedRows, 5)));

(async function init() {
  try {
    await loadData();
  } catch (err) {
    warningEl.textContent = "CSV를 불러오지 못했습니다. (웹에 게시/권한/CORS 문제일 수 있음) " + err.message;
    warningEl.style.display = "block";
    metaEl.textContent = "Loading failed";
  }
})();
