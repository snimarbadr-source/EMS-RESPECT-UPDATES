/* ========= بيانات ========= */
const LOCS = ["لوس", "ساندي", "بوليتو", "خارج الخدمة"];

let rows = [];
let editingId = null;
let isRunning = false;

const $ = (id) => document.getElementById(id);

/* ========= عناصر ========= */
const rowsTbody = $("rowsTbody");
const finalText = $("finalText");

const receiverName = $("receiverName");
const receiverCode = $("receiverCode");
const deputyName = $("deputyName");
const deputyCode = $("deputyCode");
const notesEl = $("notes");

const imageInput = $("imageInput");
const dropzone = $("dropzone");
const pickBtn = $("pickBtn");

const progressWrap = $("progressWrap");
const progressText = $("progressText");
const progressFill = $("progressFill");

const intro = $("intro");
const introLogo = $("introLogo");
const brandLeft = $("brandLeft");
const brandRight = $("brandRight");

const modalOverlay = $("modalOverlay");
const modalTitle = $("modalTitle");
const modalClose = $("modalClose");
const modalSave = $("modalSave");
const modalDelete = $("modalDelete");
const mCode = $("mCode");
const mName = $("mName");
const mLoc = $("mLoc");

const addRowBtn = $("addRowBtn");
const copyBtn = $("copyBtn");
const clearAllBtn = $("clearAllBtn");

/* ========= أدوات ========= */
const uid = () => Math.random().toString(36).slice(2, 10);

function sanitizeArabicName(s) {
  return (s || "")
    .replace(/[^\u0600-\u06FF\sـ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCodeChars(s){
  return (s || "")
    .replace(/[|]/g, "I")
    .replace(/[l]/g, "I")
    .replace(/[oO]/g, "0")
    .replace(/[س]/g, "S") // أحياناً OCR يلخبطها داخل كود
    .trim();
}

function sanitizeCode(s) {
  return normalizeCodeChars(s)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-/g, "")
    .trim();
}

function removeJunkSymbols(s) {
  return (s || "").replace(/[#!@\$%\^&\*\(\)\[\]\{\}_=+\\|;:'",.<>\/\?~`]+/g, " ");
}



function bestCodeFromString(s){
  // ندعم وجود "-" داخل الكود (مثل N-4) أو شرطة طويلة
  const raw = (s || "").toString();
  const t = sanitizeCode(raw.replace(/\s+/g,"").replace(/–/g,"-").replace(/—/g,"-"));

  // الأكواد المسموحة (الأطول أولاً)
  const patterns = [
    /\bDS-?\d{1,3}\b/,
    /\bDA-?\d{1,3}\b/,
    /\bAD-?\d{1,3}\b/,
    /\bD-?\d{1,3}\b/,
    /\bN-?\d{1,3}\b/,
    /\bC-?\d{1,3}\b/,
    /\bT-?\d{1,3}\b/,
    /\bV-?\d{1,3}\b/,
    /\bA-?\d{1,3}\b/,
  ];

  for (const p of patterns) {
    const m = t.match(p);
    if (m) return m[0].replace("-", "");
  }
  return "";
}



function extractCodeAndNameFromText(text) {
  let clean = removeJunkSymbols(text)
    .replace(/\u200f|\u200e/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return null;

  const codeMatch = clean.match(/([A-Za-z]{1,6}\s*-\s*\d{1,3}|[A-Za-z]{1,6}\s*\d{1,3})/);
  let code = codeMatch ? sanitizeCode(codeMatch[0]) : "";

  if (!code) {
    const toks = clean.split(" ");
    for (const tok of toks) {
      if (/\d/.test(tok)) {
        const cand = bestCodeFromString(tok);
        if (cand) { code = cand; break; }
      }
    }
  }
  if (!code) return null;

  let namePart = clean;
  if (codeMatch) namePart = clean.replace(codeMatch[0], " ");
  else namePart = clean.replace(new RegExp(code, "i"), " ");

  let name = sanitizeArabicName(namePart);
  if (!name) {
    const arabicChunks = clean.match(/[\u0600-\u06FF\sـ]{2,}/g);
    if (arabicChunks) name = sanitizeArabicName(arabicChunks.join(" "));
  }

  if (!code || !name) return null;
  return { code, name };
}

function autoSplitToModalFields(text) {
  const item = extractCodeAndNameFromText(text);
  if (!item) return false;
  mCode.value = item.code;
  mName.value = item.name;
  return true;
}

/* ========= رندر ========= */
function escapeHtml(s){
  return String(s || "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function renderRows() {
  rowsTbody.innerHTML = rows.map(r => {
    const locPill = `<span class="pill">${escapeHtml(r.loc)}</span>`;
    return `
      <tr data-id="${r.id}">
        <td>${escapeHtml(r.code)}</td>
        <td>${escapeHtml(r.name)}</td>
        <td>${locPill}</td>
        <td>
          <div class="t-actions">
            <button class="btn small btn-secondary" data-action="edit">تعديل</button>
            <button class="btn small btn-ghost" data-action="del">حذف</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
  rebuildFinalText();
}

/* ========= النص النهائي ========= */
function formatGroup(arr){
  if (!arr || arr.length === 0) return "—";
  return arr.map(x => `${x.name} | ${x.code}`).join("\n");
}

function rebuildFinalText() {
  const rName = sanitizeArabicName(receiverName.value);
  const rCode = sanitizeCode(receiverCode.value);
  const dName = sanitizeArabicName(deputyName.value);
  const dCode = sanitizeCode(deputyCode.value);
  const notes = (notesEl.value || "تحديث").trim() || "تحديث";

  const groups = { "لوس": [], "ساندي": [], "بوليتو": [], "خارج الخدمة": [] };
  for (const r of rows) (groups[r.loc] ||= []).push(r);

  let inFieldCount = 0;
  if (dName && dCode) inFieldCount += 1;
  for (const loc of ["لوس", "ساندي", "بوليتو"]) inFieldCount += (groups[loc]?.length || 0);
  const offCount = (groups["خارج الخدمة"]?.length || 0);

  const lines = [];
  lines.push("استلام العمليات");
  lines.push("");
  lines.push(`المستلم : ${rName || "—"}${rCode ? " | " + rCode : ""}`);
  lines.push("");
  lines.push(`النائب : ${dName || "—"}${dCode ? " | " + dCode : ""}`);
  lines.push("");
  lines.push(`عدد و اسماء الوحدات الاسعافيه في الميدان :{${inFieldCount}}`);
  lines.push("");
  lines.push("مستشفى لوس");
  lines.push(formatGroup(groups["لوس"]));
  lines.push("");
  lines.push("مستشفى ساندي");
  lines.push(formatGroup(groups["ساندي"]));
  lines.push("");
  lines.push("مستشفى بوليتو");
  lines.push(formatGroup(groups["بوليتو"]));
  lines.push("");
  lines.push(`خارج الخدمة : (${offCount})`);
  if (offCount > 0) lines.push(formatGroup(groups["خارج الخدمة"]));
  lines.push("");
  lines.push("تم استلام العمليات و جاهزون للتعامل مع البلاغات");
  lines.push("");
  lines.push(`الملاحظات : ${notes}`);

  finalText.value = lines.join("\n");
}

/* ========= مودال ========= */
function openModal(mode, row) {
  modalOverlay.classList.remove("hidden");
  if (mode === "add") {
    editingId = null;
    modalTitle.textContent = "إضافة سطر";
    modalDelete.classList.add("hidden");
    mCode.value = "";
    mName.value = "";
    mLoc.value = "لوس";
    mCode.focus();
  } else {
    editingId = row.id;
    modalTitle.textContent = "تعديل السطر";
    modalDelete.classList.remove("hidden");
    mCode.value = row.code;
    mName.value = row.name;
    mLoc.value = row.loc;
    mName.focus();
  }
}
function closeModal() { modalOverlay.classList.add("hidden"); editingId = null; }

function saveModal() {
  autoSplitToModalFields(mCode.value);
  autoSplitToModalFields(mName.value);

  const code = sanitizeCode(mCode.value);
  const name = sanitizeArabicName(mName.value);
  const loc = LOCS.includes(mLoc.value) ? mLoc.value : "لوس";

  if (!code || !name) { alert("لازم الكود + الاسم."); return; }

  if (editingId) {
    const idx = rows.findIndex(r => r.id === editingId);
    if (idx !== -1) rows[idx] = { ...rows[idx], code, name, loc };
  } else {
    rows.unshift({ id: uid(), code, name, loc });
  }
  closeModal();
  renderRows();
}

function deleteModal() {
  if (!editingId) return;
  rows = rows.filter(r => r.id !== editingId);
  closeModal();
  renderRows();
}

["paste","input"].forEach(evt=>{
  mCode.addEventListener(evt, ()=> queueMicrotask(()=> autoSplitToModalFields(mCode.value)));
  mName.addEventListener(evt, ()=> queueMicrotask(()=> autoSplitToModalFields(mName.value)));
});

/* ========= إدخال صورة ========= */
let selectedImageFile = null;

function setSelectedFile(file){
  selectedImageFile = file;
  if (file) {
    dropzone.querySelector(".dz-sub").textContent = "تم التقاط الصورة — جاري الاستخراج...";
    runPipeline();
  } else {
    dropzone.querySelector(".dz-sub").textContent = "أو اسحب صورة هنا — سيتم الاستخراج تلقائيًا بدون زر تشغيل.";
  }
}

pickBtn.addEventListener("click", ()=> imageInput.click());
dropzone.addEventListener("click", ()=> { dropzone.focus(); });

imageInput.addEventListener("change", (e) => setSelectedFile(e.target.files?.[0] || null));

dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  setSelectedFile(e.dataTransfer.files?.[0] || null);
});

function handlePaste(e){
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const it of items) {
    if (it.type?.startsWith("image/")) {
      const blob = it.getAsFile();
      if (blob) {
        setSelectedFile(blob);
        e.preventDefault();
        break;
      }
    }
  }
}
document.addEventListener("paste", handlePaste);
dropzone.addEventListener("paste", handlePaste);

/* ========= تحسين الصورة ========= */
function convolve(ctx, w, h, kernel){
  const src = ctx.getImageData(0,0,w,h);
  const dst = ctx.createImageData(w,h);
  const s = src.data, d = dst.data;
  for (let y=1;y<h-1;y++){
    for (let x=1;x<w-1;x++){
      const idx = (y*w + x)*4;
      let sum =
        s[idx-w*4-4]*kernel[0] + s[idx-w*4]*kernel[1] + s[idx-w*4+4]*kernel[2] +
        s[idx-4]*kernel[3]     + s[idx]*kernel[4]     + s[idx+4]*kernel[5] +
        s[idx+w*4-4]*kernel[6] + s[idx+w*4]*kernel[7] + s[idx+w*4+4]*kernel[8];
      sum = Math.max(0, Math.min(255, sum));
      d[idx]=d[idx+1]=d[idx+2]=sum;
      d[idx+3]=255;
    }
  }
  ctx.putImageData(dst,0,0);
}



function dilateBinary(imgData, w, h, radius){
  const src = new Uint8ClampedArray(imgData.data);
  const d = imgData.data;
  const r = radius;
  for (let y=0;y<h;y++){
    for (let x=0;x<w;x++){
      const idx = (y*w + x)*4;
      if (src[idx] === 0) continue;
      let makeBlack = false;
      for (let dy=-r; dy<=r && !makeBlack; dy++){
        const ny = y+dy;
        if (ny<0||ny>=h) continue;
        for (let dx=-r; dx<=r; dx++){
          const nx = x+dx;
          if (nx<0||nx>=w) continue;
          const nidx = (ny*w + nx)*4;
          if (src[nidx] === 0){ makeBlack = true; break; }
        }
      }
      if (makeBlack){
        d[idx]=d[idx+1]=d[idx+2]=0;
        d[idx+3]=255;
      }
    }
  }
}

function removeSmallComponents(imgData, w, h, minArea){
  const d = imgData.data;
  const visited = new Uint8Array(w*h);
  const idx1 = (x,y)=> (y*w + x);
  function isBlack(i){ return d[i*4] === 0; }
  const stack = [];
  for (let y=0;y<h;y++){
    for (let x=0;x<w;x++){
      const pi = idx1(x,y);
      if (visited[pi]) continue;
      visited[pi]=1;
      if (!isBlack(pi)) continue;

      const comp = [pi];
      stack.length = 0;
      stack.push(pi);

      while(stack.length){
        const cur = stack.pop();
        const cx = cur % w;
        const cy = (cur / w) | 0;

        const neigh = [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]];
        for (const [nx,ny] of neigh){
          if (nx<0||ny<0||nx>=w||ny>=h) continue;
          const ni = idx1(nx,ny);
          if (visited[ni]) continue;
          visited[ni]=1;
          if (!isBlack(ni)) continue;
          stack.push(ni);
          comp.push(ni);
        }
      }

      if (comp.length < minArea){
        for (const p of comp){
          const o = p*4;
          d[o]=d[o+1]=d[o+2]=255;
          d[o+3]=255;
        }
      }
    }
  }
}

async function preprocessVariant(file, opts){
  const img = new Image();
  img.decoding = "async";
  const url = URL.createObjectURL(file);
  try {
    await new Promise((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Image load failed"));
      img.src = url;
    });

    const scale = opts.scale ?? 4;
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(img.width * scale);
    canvas.height = Math.floor(img.height * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently:true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;

    let sum = 0;
    const step = 24;
    for (let i=0;i<d.length;i+=4*step){
      sum += (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]);
    }
    const avg = sum / (d.length/(4*step));
    const darkBg = (opts.forceInvert === true) ? true : (opts.forceInvert === false ? false : (avg < 130));

    const contrast = opts.contrast ?? 1.9;
    for (let i=0;i<d.length;i+=4){
      let v = (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]);
      v = (v - 128) * contrast + 128;
      if (darkBg) v = 255 - v;
      v = Math.max(0, Math.min(255, v));
      d[i]=d[i+1]=d[i+2]=v;
      d[i+3]=255;
    }
    ctx.putImageData(imgData,0,0);

    if (opts.sharpen){
      convolve(ctx, canvas.width, canvas.height, [0,-1,0,-1,5,-1,0,-1,0]);
    }

    const imgData2 = ctx.getImageData(0,0,canvas.width,canvas.height);
    const d2 = imgData2.data;
    const thr = opts.thresh ?? 150;
    for (let i=0;i<d2.length;i+=4){
      const v = d2[i];
      const t = v > thr ? 255 : 0;
      d2[i]=d2[i+1]=d2[i+2]=t;
      d2[i+3]=255;
    }

    // إزالة النقاط/الضوضاء الصغيرة (مثل الدوائر الملونة)
    removeSmallComponents(imgData2, canvas.width, canvas.height, 90);
    // تقوية الحروف الرقيقة
    dilateBinary(imgData2, canvas.width, canvas.height, 1);
    ctx.putImageData(imgData2,0,0);

    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* Progress */
function setProgress(pct) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  progressWrap.setAttribute("aria-hidden", "false");
  progressText.textContent = v + "%";
  progressFill.style.width = v + "%";
}
function resetProgress() {
  progressWrap.setAttribute("aria-hidden", "true");
  progressText.textContent = "0%";
  progressFill.style.width = "0%";
}

/* ========= استخراج أفضل لجدول: استخدم lines ثم عمود الكود/الاسم ========= */
function extractFromLines(lines){
  if (!Array.isArray(lines) || !lines.length) return [];

  const out = [];
  for (const ln of lines) {
    // lines have words: ln.words
    const words = ln.words || [];
    if (!words.length) continue;

    // Split words by x (RTL table: code is right side, name more left)
    // We'll pick code as word(s) with digits and mostly latin, near max x.
    let codeCand = "";
    let codeX = -Infinity;

    for (const w of words) {
      const t = (w.text || "").trim();
      if (!t) continue;
      if (!/\d/.test(t)) continue;
      const c = bestCodeFromString(t);
      if (!c) continue;
      const x = (w.bbox?.x0 ?? 0);
      if (x > codeX) { codeX = x; codeCand = c; }
    }

    // Name: collect Arabic-ish words excluding code-ish ones
    const nameParts = [];
    for (const w of words) {
      const t0 = (w.text || "").trim();
      if (!t0) continue;
      const t = removeJunkSymbols(t0).trim();
      if (!t) continue;

      const maybeCode = bestCodeFromString(t);
      if (maybeCode && maybeCode === codeCand) continue;
      // keep arabic segments
      const ar = sanitizeArabicName(t);
      if (ar) nameParts.push(ar);
    }

    const name = sanitizeArabicName(nameParts.join(" "));
    const code = sanitizeCode(codeCand);

    if (code && name) out.push({ code, name });
    else {
      // fallback parse full line text
      const full = (ln.text || words.map(w=>w.text).join(" ")).trim();
      const parsed = extractCodeAndNameFromText(full);
      if (parsed) out.push(parsed);
    }
  }

  // unique
  const seen = new Set();
  const unique = [];
  for (const it of out) {
    const k = it.code + "::" + it.name;
    if (!seen.has(k)) { seen.add(k); unique.push(it); }
  }
  return unique;
}


function extractFromWords(words) {
  if (!Array.isArray(words) || !words.length) return [];

  const tol = 26;
  const buckets = [];

  for (const w of words) {
    const raw = (w.text || "").trim();
    if (!raw) continue;
    const txt = removeJunkSymbols(raw).trim();
    if (!txt) continue;

    const y = (w.bbox?.y0 ?? 0);
    let b = buckets.find(x => Math.abs(x.y - y) <= tol);
    if (!b) { b = { y, items: [] }; buckets.push(b); }
    b.items.push({ text: txt, x: (w.bbox?.x0 ?? 0) });
  }

  buckets.sort((a,b)=>a.y-b.y);

  const out = [];
  for (const b of buckets) {
    b.items.sort((a,b)=>a.x-b.x);

    let code = "";
    let codeIdx = -1;
    for (let i=0;i<b.items.length;i++){
      const c = bestCodeFromString(b.items[i].text);
      if (c) { code = c; codeIdx = i; break; }
    }

    const full = b.items.map(x=>x.text).join(" ");
    const parsed = extractCodeAndNameFromText(full);
    if (!code && parsed) code = parsed.code;

    let name = "";
    if (parsed && parsed.name) {
      name = parsed.name;
    } else {
      const parts = [];
      for (let i=0;i<b.items.length;i++){
        if (i === codeIdx) continue;
        const ar = sanitizeArabicName(b.items[i].text);
        if (ar) parts.push(ar);
      }
      name = sanitizeArabicName(parts.join(" "));
    }

    if (code && name && name.length >= 2) out.push({ code: sanitizeCode(code), name });
  }

  const seen = new Set();
  const unique = [];
  for (const it of out) {
    const k = it.code + "::" + it.name;
    if (!seen.has(k)) { seen.add(k); unique.push(it); }
  }
  return unique;
}


function extractFromText(text){
  const lines = (text || "").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const out = [];
  for (const line of lines) {
    const item = extractCodeAndNameFromText(line);
    if (item) out.push(item);
  }
  return out;
}


function extractFromLoose(text){
  const t = (text || "").replace(/\u200f|\u200e/g," ").replace(/\s+/g," ").trim();
  if (!t) return [];
  const out = [];
  const codeRe = /\b(?:DS|DA|AD|D|N|C|T|V|A)\s*-\s*\d{1,3}\b|\b(?:DS|DA|AD|D|N|C|T|V|A)\s*\d{1,3}\b/g;
  let m;
  while((m = codeRe.exec(t)) !== null){
    const codeRaw = m[0];
    const code = sanitizeCode(codeRaw);
    const start = Math.max(0, m.index - 40);
    const end = Math.min(t.length, m.index + codeRaw.length + 60);
    const window = t.slice(start, end);
    const ar = window.match(/[\u0600-\u06FF][\u0600-\u06FF\sـ]{2,}/g);
    const name = ar ? sanitizeArabicName(ar[0]) : "";
    if (code && name) out.push({code, name});
  }
  const seen = new Set();
  return out.filter(it=>{
    const k=it.code+"::"+it.name;
    if(seen.has(k)) return false;
    seen.add(k); return true;
  });
}


function addExtractedRows(extracted) {
  if (!extracted.length) return;
  const newRows = extracted.map(x => ({ id: uid(), code: x.code, name: x.name, loc: "لوس" }));
  const seen = new Set(rows.map(r => `${r.code}::${r.name}`));
  for (const r of newRows) {
    const k = `${r.code}::${r.name}`;
    if (!seen.has(k)) { rows.push(r); seen.add(k); }
  }
}



function rotateCanvas(srcCanvas, deg){
  const rad = (deg * Math.PI) / 180;
  const w = srcCanvas.width, h = srcCanvas.height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently:true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0,0,w,h);
  ctx.translate(w/2, h/2);
  ctx.rotate(rad);
  ctx.drawImage(srcCanvas, -w/2, -h/2);
  return c;
}

function scaleCanvas(srcCanvas, factor){
  const w = Math.max(1, Math.floor(srcCanvas.width * factor));
  const h = Math.max(1, Math.floor(srcCanvas.height * factor));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently:true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(srcCanvas, 0, 0, w, h);
  return c;
}

function clusterByY(words, tol){
  const buckets = [];
  for (const w of (words || [])){
    const t = (w.text || "").trim();
    if (!t) continue;
    const y = (w.bbox?.y0 ?? 0);
    let b = buckets.find(x => Math.abs(x.y - y) <= tol);
    if (!b) { b = { y, items: [] }; buckets.push(b); }
    b.items.push({ text: t, x: (w.bbox?.x0 ?? 0), bbox: w.bbox });
  }
  buckets.sort((a,b)=>a.y-b.y);
  for (const b of buckets) b.items.sort((a,b)=>a.x-b.x);
  return buckets;
}

async function scoreCodesQuick(canvas){
  // سرعة: نصغر الصورة للتقييم فقط
  const small = scaleCanvas(canvas, 0.55);
  const res = await recognizeCode(small, ()=>{});
  const codes = extractCodesFromWords(res?.data?.words || []);
  return codes.length;
}

async function pickBestAngle(canvas){
  // صور الجوال غالباً تحتاج تصحيح بسيط
  const angles = [-6, -3, 0, 3, 6];
  let best = { angle: 0, score: -1, canvas };
  for (const a of angles){
    const r = (a === 0) ? canvas : rotateCanvas(canvas, a);
    const s = await scoreCodesQuick(r);
    if (s > best.score){
      best = { angle: a, score: s, canvas: r };
    }
  }
  return best.canvas;
}

async function recognizeNameLine(canvas, onProgress){
  return await Tesseract.recognize(canvas, "ara", {
    logger: onProgress,
    tessedit_pageseg_mode: 7,
    preserve_interword_spaces: 1
  });
}

async function extractByCodeAnchors(fullCanvas, progressBase, progressSpan){
  const w = fullCanvas.width, h = fullCanvas.height;

  // قص منطقة الأكواد فقط (نتجنب عمود النقاط يميناً)
  const codeArea = cropCanvas(fullCanvas, Math.floor(w*0.66), 0, Math.floor(w*0.24), h);
  const codeRes = await recognizeCode(codeArea, (m)=>{
    if (m?.status === "recognizing text" && typeof m.progress === "number"){
      setProgress(progressBase + (m.progress*0.35)*progressSpan);
    }
  });

  // اجمع كلمات الأكواد فقط
  const codeWords = (codeRes?.data?.words || []).filter(wd => bestCodeFromString(wd.text || ""));
  if (!codeWords.length) return [];

  const buckets = clusterByY(codeWords, 20);
  const rows = [];

  for (let i=0;i<buckets.length;i++){
    const b = buckets[i];
    const lineText = b.items.map(x=>x.text).join(" ");
    let code = bestCodeFromString(lineText);
    if (!code){
      for (const it of b.items){
        const c = bestCodeFromString(it.text);
        if (c){ code = c; break; }
      }
    }
    code = sanitizeCode(code || "");
    if (!code) continue;

    // حساب شريط الاسم حسب Y من الكود
    const y0 = Math.max(0, Math.floor((b.y - 18)));
    const y1 = Math.min(h, Math.floor((b.y + 42)));
    const stripH = Math.max(28, y1 - y0);

    // عمود الأسماء (نقصي عمود النقاط وعمود الأكواد)
    const nameStrip = cropCanvas(fullCanvas, Math.floor(w*0.02), y0, Math.floor(w*0.62), stripH);

    const nameRes = await recognizeNameLine(nameStrip, (m)=>{
      if (m?.status === "recognizing text" && typeof m.progress === "number"){
        // من 35% إلى 100%
        const base = progressBase + 0.35*progressSpan;
        const span = 0.65*progressSpan;
        setProgress(base + ( (i/buckets.length) + m.progress*(1/buckets.length) ) * span);
      }
    });

    const txt = (nameRes?.data?.text || "").trim();
    let name = sanitizeArabicName(txt);

    // fallback: حاول استخراج اسم من نص يحتوي أحياناً على الكود
    if (!name){
      const parsed = extractCodeAndNameFromText(txt);
      name = parsed?.name ? parsed.name : "";
    }

    if (name && name.length >= 2){
      rows.push({ code, name });
    }
  }

  // unique
  const seen = new Set();
  return rows.filter(r=>{
    const k = r.code+"::"+r.name;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
}

function cropCanvas(srcCanvas, x, y, w, h){
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  const ctx = c.getContext("2d", { willReadFrequently:true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(srcCanvas, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}

function wordsToBuckets(words, tol){
  const buckets = [];
  for (const w of (words || [])){
    const t0 = (w.text || "").trim();
    if (!t0) continue;
    const y = (w.bbox?.y0 ?? 0);
    let b = buckets.find(x => Math.abs(x.y - y) <= tol);
    if (!b) { b = { y, items: [] }; buckets.push(b); }
    b.items.push({ text: t0, x: (w.bbox?.x0 ?? 0) });
  }
  buckets.sort((a,b)=>a.y-b.y);
  for (const b of buckets) b.items.sort((a,b)=>a.x-b.x);
  return buckets;
}

function extractCodesFromWords(words){
  const buckets = wordsToBuckets(words, 24);
  const codes = [];
  for (const b of buckets){
    let code = "";
    for (const it of b.items){
      const c = bestCodeFromString(it.text);
      if (c) { code = c; break; }
    }
    if (!code){
      const full = b.items.map(x=>x.text).join(" ");
      const parsed = extractCodeAndNameFromText(full);
      if (parsed?.code) code = parsed.code;
    }
    if (code) codes.push({ y: b.y, code: sanitizeCode(code) });
  }
  return codes;
}

function extractNamesFromWords(words){
  const buckets = wordsToBuckets(words, 24);
  const names = [];
  for (const b of buckets){
    const full = b.items.map(x=>x.text).join(" ");
    let name = sanitizeArabicName(full);
    if (!name){
      const parts = [];
      for (const it of b.items){
        const ar = sanitizeArabicName(it.text);
        if (ar) parts.push(ar);
      }
      name = sanitizeArabicName(parts.join(" "));
    }
    if (name && name.length >= 2) names.push({ y: b.y, name });
  }
  return names;
}

function mergeNameCodeLines(names, codes){
  const used = new Set();
  const out = [];
  for (const n of names){
    let bestIdx = -1;
    let bestDist = 1e9;
    for (let i=0;i<codes.length;i++){
      if (used.has(i)) continue;
      const d = Math.abs(codes[i].y - n.y);
      if (d < bestDist){
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1 && bestDist <= 45){
      used.add(bestIdx);
      out.push({ code: codes[bestIdx].code, name: n.name });
    }
  }
  return out.filter(x => bestCodeFromString(x.code) && x.name);
}

async function recognizeCode(canvas, onProgress){
  return await Tesseract.recognize(canvas, "eng", {
    logger: onProgress,
    tessedit_pageseg_mode: 6,
    preserve_interword_spaces: 1,
    tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-"
  });
}

async function recognizeName(canvas, onProgress){
  return await Tesseract.recognize(canvas, "ara", {
    logger: onProgress,
    tessedit_pageseg_mode: 6,
    preserve_interword_spaces: 1
  });
}


async function twoPassExtract(preCanvas, progressBase, progressSpan){
  // 1) قص تلقائي لمكان النص
  const cropped0 = autoCropCanvas(preCanvas, 18);

  // 2) تصحيح ميلان بسيط (مفيد لصور الجوال)
  const cropped = await pickBestAngle(cropped0);

  // 3) أفضل طريقة: اربط الاسم بالكود حسب سطر الكود (يتجاهل النقاط تماماً)
  const anchored = await extractByCodeAnchors(cropped, progressBase, progressSpan);
  if (anchored.length >= 6) return anchored;

  // 4) fallback: استخراج ثنائي عمود/عمود
  const w = cropped.width, h = cropped.height;
  const nameCrop = cropCanvas(cropped, Math.floor(w*0.02), 0, Math.floor(w*0.66), h);
  const codeCrop = cropCanvas(cropped, Math.floor(w*0.68), 0, Math.floor(w*0.24), h);

  const codeRes = await recognizeCode(codeCrop, (m)=>{
    if (m?.status === "recognizing text" && typeof m.progress === "number"){
      setProgress(progressBase + (m.progress*0.5)*progressSpan);
    }
  });

  const nameRes = await recognizeName(nameCrop, (m)=>{
    if (m?.status === "recognizing text" && typeof m.progress === "number"){
      setProgress(progressBase + (0.5 + m.progress*0.5)*progressSpan);
    }
  });

  const codes = extractCodesFromWords(codeRes?.data?.words || []);
  const names = extractNamesFromWords(nameRes?.data?.words || []);

  const merged = mergeNameCodeLines(names, codes);
  // ادمج نتيجتين لو anchored طلّع جزء بسيط
  const map = new Map();
  for (const r of merged) map.set(r.code+"::"+r.name, r);
  for (const r of anchored) map.set(r.code+"::"+r.name, r);

  return Array.from(map.values());
}


async function recognizeWith(canvas, psm, onProgress){
  // Whitelist helps codes
  return await Tesseract.recognize(canvas, "ara+eng", {
    logger: onProgress,
    tessedit_pageseg_mode: psm,
    preserve_interword_spaces: 1,
    tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-اأإآبتثجحخدذرزسشصضطظعغفقكلمنهويىةءؤئ " 
  });
}

async function runPipeline(){
  if (!selectedImageFile || isRunning) return;
  isRunning = true;
  setProgress(0);

  try{
    const variants = [
      {scale:6, contrast:2.00, sharpen:true, thresh:150, forceInvert:null, psm:4},
      {scale:6, contrast:1.95, sharpen:true, thresh:145, forceInvert:null, psm:6},
      {scale:4, contrast:1.95, sharpen:true, thresh:160, forceInvert:true, psm:4},
      {scale:4, contrast:1.95, sharpen:true, thresh:160, forceInvert:false, psm:4},
      {scale:4, contrast:1.85, sharpen:false, thresh:150, forceInvert:null, psm:11},
    ];

    let extracted = [];
    let best = [];
    let bestCount = 0;

    for (let vi=0; vi<variants.length; vi++){
      const v = variants[vi];
      const canvas = await preprocessVariant(selectedImageFile, v);

      // استخراج ثنائي: أسماء + أكواد (أفضل للصور مع نقاط الحالة)
      extracted = await twoPassExtract(canvas, (vi/variants.length)*100, (1/variants.length)*100);

      // fallback إضافي عند الحاجة: OCR كامل للنص
      if (!extracted.length){
        const result = await recognizeWith(canvas, v.psm, (m)=>{
          if (m?.status === "recognizing text" && typeof m.progress === "number") {
            const base = (vi/variants.length)*100;
            const span = (1/variants.length)*100;
            setProgress(base + m.progress*span);
          }
        });
        const data = result?.data || {};
        const text = (data.text || "").trim();
        extracted = extractFromWords(data.words || []);
        if (!extracted.length) extracted = extractFromText(text);
        if (!extracted.length) extracted = extractFromLoose(text);
      }

      extracted = extracted.filter(x => x.code && x.name && x.name.length >= 2);

      if (extracted.length > bestCount){
        best = extracted;
        bestCount = extracted.length;
      }
      if (bestCount >= 10) break;
    }

    extracted = best;

    addExtractedRows(extracted);
    renderRows();
    setProgress(100);

    if (!extracted.length){
      alert("ما قدرنا نطلع كل السطور. جرّب قص القائمة فقط (بدون العنوان والأزرار).");
    }
  } catch(err){
    console.error(err);
    alert("صار خطأ أثناء المعالجة.");
  } finally{
    setTimeout(()=> resetProgress(), 1200);
    dropzone.querySelector(".dz-sub").textContent = "أو اسحب صورة هنا — سيتم الاستخراج تلقائيًا بدون زر تشغيل.";
    isRunning = false;
  }
}

/* ========= أحداث عامة ========= */
addRowBtn.addEventListener("click", () => openModal("add"));
modalClose.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => { if (e.target === modalOverlay) closeModal(); });
modalSave.addEventListener("click", saveModal);
modalDelete.addEventListener("click", deleteModal);

rowsTbody.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const tr = e.target.closest("tr");
  if (!tr) return;

  const id = tr.getAttribute("data-id");
  const row = rows.find(r => r.id === id);
  if (!row) return;

  const action = btn.getAttribute("data-action");
  if (action === "edit") openModal("edit", row);
  else if (action === "del") { if (confirm("حذف هذا السطر؟")) { rows = rows.filter(r => r.id !== id); renderRows(); } }
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(finalText.value || "");
    copyBtn.textContent = "تم النسخ ✅";
    setTimeout(() => (copyBtn.textContent = "نسخ للحافظة"), 900);
  } catch {
    alert("ما قدرت أنسخ.");
  }
});

clearAllBtn.addEventListener("click", () => {
  if (!confirm("متأكد تبغى مسح كل البيانات؟")) return;
  rows = [];
  receiverName.value = "";
  receiverCode.value = "";
  deputyName.value = "";
  deputyCode.value = "";
  notesEl.value = "تحديث";
  renderRows();
});

[receiverName, receiverCode, deputyName, deputyCode].forEach(el => {
  el.addEventListener("input", () => rebuildFinalText());
});
notesEl.addEventListener("input", () => {
  if (!notesEl.value.trim()) notesEl.value = "تحديث";
  rebuildFinalText();
});

/* ========= Intro + logo placement ========= */
function placeOneLogo() {
  const logos = ["./assets/logo-left.png", "./assets/logo-right.png"];
  const chosen = logos[Math.floor(Math.random()*logos.length)];
  const side = Math.random() < 0.5 ? "left" : "right";

  introLogo.src = chosen;

  const img = document.createElement("img");
  img.className = "logo";
  img.src = chosen;
  img.alt = "Logo";

  brandLeft.innerHTML = "";
  brandRight.innerHTML = "";
  if (side === "left") brandLeft.appendChild(img);
  else brandRight.appendChild(img);
}

function playIntro() {
  setTimeout(()=> {
    intro.classList.add("hide");
    setTimeout(()=> intro.remove(), 700);
  }, 1800);
}

/* ========= تشغيل أولي ========= */
if (!notesEl.value.trim()) notesEl.value = "تحديث";
resetProgress();
placeOneLogo();
renderRows();
playIntro();

// مهم: اجعل منطقة اللصق جاهزة للفوكس
setTimeout(()=> dropzone.focus(), 50);
