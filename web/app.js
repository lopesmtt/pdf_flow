const API_BASE_URL = window.location.origin;
const THEME_STORAGE_KEY = "pdf_flow_theme";

const themeToggleBtn = document.getElementById("themeToggleBtn");
const themeIconMoon = document.getElementById("themeIconMoon");
const themeIconSun = document.getElementById("themeIconSun");
const themeColorMeta = document.getElementById("themeColorMeta");

const pdfInputEl = document.getElementById("pdfInput");
const uploadDropzoneBtn = document.getElementById("uploadDropzoneBtn");
const dropzoneHintEl = document.getElementById("dropzoneHint");
const statusFeedbackEl = document.getElementById("statusFeedback");

const toolMergeBtn = document.getElementById("toolMergeBtn");
const toolExtractBtn = document.getElementById("toolExtractBtn");
const toolRotateBtn = document.getElementById("toolRotateBtn");
const toolRemovePagesBtn = document.getElementById("toolRemovePagesBtn");

const emptyQueueStateEl = document.getElementById("emptyQueueState");
const queueCountBadgeEl = document.getElementById("queueCountBadge");
const queueEl = document.getElementById("pdfQueue");
const mergeQueueBtn = document.getElementById("mergeQueueBtn");

// Elementos do Leitor em Tela Inteira
const fsReaderEl = document.getElementById("fullscreenReader");
const fsBackBtn = document.getElementById("fsBackBtn");
const fsDocTitleEl = document.getElementById("fsDocTitle");
const fsDocSubtitleEl = document.getElementById("fsDocSubtitle");
const fsShareBtn = document.getElementById("fsShareBtn");
const fsDownloadBtn = document.getElementById("fsDownloadBtn");
const fsCanvasStageEl = document.getElementById("fsCanvasStage");
const fsPdfCanvasEl = document.getElementById("fsPdfCanvas");
const fsPrevPageBtn = document.getElementById("fsPrevPageBtn");
const fsNextPageBtn = document.getElementById("fsNextPageBtn");
const fsPageBadgeEl = document.getElementById("fsPageBadge");

const fsPageDrawerEl = document.getElementById("fsPageDrawer");
const fsPageDrawerInputEl = document.getElementById("fsPageDrawerInput");
const fsPageDrawerConfirmBtn = document.getElementById("fsPageDrawerConfirmBtn");
const fsPageDrawerCloseBtn = document.getElementById("fsPageDrawerCloseBtn");

const fsZoomBtn = document.getElementById("fsZoomBtn");
const fsZoomLabelEl = document.getElementById("fsZoomLabel");
const fsRotateBtn = document.getElementById("fsRotateBtn");
const fsExtractBtn = document.getElementById("fsExtractBtn");
const fsSaveBtn = document.getElementById("fsSaveBtn");

const historyEl = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const viewFlowEl = document.getElementById("view-flow");
const viewHistoryEl = document.getElementById("view-history");
const navBtns = document.querySelectorAll(".nav-btn");

/* =========================================================
   ALTERNÂNCIA DE TEMA (DARK MODE #0A192F)
   ========================================================= */

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  themeIconMoon.classList.toggle("hidden", isDark);
  themeIconSun.classList.toggle("hidden", !isDark);
  if (themeColorMeta) {
    themeColorMeta.setAttribute("content", isDark ? "#061021" : "#0A192F");
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "dark" || saved === "light") {
    applyTheme(saved);
    return;
  }
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(prefersDark ? "dark" : "light");
}

themeToggleBtn.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_STORAGE_KEY, next);
  applyTheme(next);
});

initTheme();

/* =========================================================
   CONFIGURAÇÃO DO PDF.JS E ESTADO DA FILA
   ========================================================= */

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

const queuedFiles = [];
let selectedIndex = -1;
let pendingToolAction = null;
let drawerMode = "extract";

let activePdfDoc = null;
let currentPageNum = 1;
let currentRotation = 0;
const zoomLevels = [1, 1.3, 1.65];
let zoomStepIndex = 0;
let hasRotationEdit = false;

function formatSizeKb(bytes) {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function showFeedback(message, isInfo = false) {
  if (!message) {
    statusFeedbackEl.textContent = "";
    statusFeedbackEl.classList.add("hidden");
    statusFeedbackEl.classList.remove("info");
    return;
  }
  statusFeedbackEl.textContent = message;
  statusFeedbackEl.classList.toggle("info", isInfo);
  statusFeedbackEl.classList.remove("hidden");
}

function getSelectedFile() {
  if (selectedIndex < 0 || selectedIndex >= queuedFiles.length) return null;
  return queuedFiles[selectedIndex];
}

function logHistory(text) {
  const li = document.createElement("li");
  const span = document.createElement("span");
  span.textContent = text;
  li.appendChild(span);
  historyEl.prepend(li);
}

function selectFileAt(index) {
  if (index < 0 || index >= queuedFiles.length) {
    selectedIndex = -1;
  } else {
    selectedIndex = index;
  }
  hasRotationEdit = false;
  currentRotation = 0;
  renderQueue();
}

function renderQueue() {
  queueEl.innerHTML = "";
  const count = queuedFiles.length;

  queueCountBadgeEl.textContent =
    count === 1 ? "1 arquivo" : `${count} arquivos`;

  dropzoneHintEl.textContent =
    count === 0
      ? "Toque para adicionar arquivos"
      : `${count} na fila · Toque para adicionar mais`;

  emptyQueueStateEl.classList.toggle("hidden", count > 0);
  queueEl.classList.toggle("hidden", count === 0);

  if (count >= 2) {
    mergeQueueBtn.textContent = `Juntar ${count} arquivos em um PDF`;
    mergeQueueBtn.classList.remove("hidden");
  } else {
    mergeQueueBtn.classList.add("hidden");
  }

  if (!count) {
    selectedIndex = -1;
    hasRotationEdit = false;
    return;
  }

  queuedFiles.forEach((file, index) => {
    const isSelected = index === selectedIndex;
    const li = document.createElement("li");
    if (isSelected) {
      li.classList.add("selected");
    }

    const infoWrap = document.createElement("div");
    infoWrap.className = "queue-item-info";

    const radio = document.createElement("span");
    radio.className = "queue-radio";

    const textWrap = document.createElement("div");
    textWrap.className = "queue-item-text";

    const nameSpan = document.createElement("span");
    nameSpan.className = "queue-item-name";
    nameSpan.textContent = `${index + 1}. ${file.name}`;

    const sizeSpan = document.createElement("span");
    sizeSpan.className = "queue-item-size";
    sizeSpan.textContent = isSelected
      ? `${formatSizeKb(file.size)} · Selecionado`
      : formatSizeKb(file.size);

    textWrap.appendChild(nameSpan);
    textWrap.appendChild(sizeSpan);
    infoWrap.appendChild(radio);
    infoWrap.appendChild(textWrap);

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "queue-item-actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "open-item-btn";
    openBtn.textContent = "Abrir";
    openBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!isSelected) {
        selectFileAt(index);
      }
      await openFullscreenReader(queuedFiles[index]);
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-btn";
    removeBtn.textContent = "Remover";
    removeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      queuedFiles.splice(index, 1);

      if (!queuedFiles.length) {
        selectedIndex = -1;
        activePdfDoc = null;
      } else if (selectedIndex >= queuedFiles.length) {
        selectedIndex = queuedFiles.length - 1;
      } else if (index < selectedIndex) {
        selectedIndex -= 1;
      }

      renderQueue();
    });

    li.addEventListener("click", () => {
      selectFileAt(index);
    });

    actionsWrap.appendChild(openBtn);
    actionsWrap.appendChild(removeBtn);

    li.appendChild(infoWrap);
    li.appendChild(actionsWrap);
    queueEl.appendChild(li);
  });
}

/* =========================================================
   LEITOR EM TELA INTEIRA + MODO IMERSIVO
   ========================================================= */

function openPageDrawer(mode) {
  drawerMode = mode;
  fsPageDrawerInputEl.value = "";
  if (mode === "remove") {
    fsPageDrawerInputEl.placeholder = "Remover páginas (ex.: 2, 4-5)";
    fsPageDrawerConfirmBtn.textContent = "Remover";
  } else {
    fsPageDrawerInputEl.placeholder = "Extrair páginas (ex.: 1, 3-4)";
    fsPageDrawerConfirmBtn.textContent = "Extrair";
  }
  fsPageDrawerEl.classList.remove("hidden");
  fsPageDrawerInputEl.focus();
}

function parsePagesToKeep(spec, totalPages) {
  const removeSet = new Set();
  const parts = spec.split(",");

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.includes("-")) {
      const [startStr, endStr] = part.split("-").map((s) => s.trim());
      const start = Number(startStr);
      const end = Number(endStr);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > totalPages) {
        throw new Error(`Intervalo inválido: "${part}" (total: ${totalPages} páginas).`);
      }
      for (let p = start; p <= end; p++) {
        removeSet.add(p);
      }
    } else {
      const page = Number(part);
      if (!Number.isInteger(page) || page < 1 || page > totalPages) {
        throw new Error(`Página inválida: "${part}" (total: ${totalPages} páginas).`);
      }
      removeSet.add(page);
    }
  }

  const kept = [];
  for (let p = 1; p <= totalPages; p++) {
    if (!removeSet.has(p)) kept.push(p);
  }

  if (!kept.length) {
    throw new Error("Não é possível remover todas as páginas do PDF.");
  }

  return kept.join(",");
}

async function renderFullscreenPage(pageNum) {
  if (!activePdfDoc) return;

  const page = await activePdfDoc.getPage(pageNum);
  const stageWidth = Math.max(280, fsCanvasStageEl.clientWidth - 20);
  const baseViewport = page.getViewport({ scale: 1, rotation: currentRotation });

  const zoomFactor = zoomLevels[zoomStepIndex] || 1;
  const fitScale = (stageWidth / baseViewport.width) * zoomFactor;
  const outputScale = window.devicePixelRatio || 1;

  const viewport = page.getViewport({ scale: fitScale, rotation: currentRotation });
  const ctx = fsPdfCanvasEl.getContext("2d");

  fsPdfCanvasEl.width = Math.floor(viewport.width * outputScale);
  fsPdfCanvasEl.height = Math.floor(viewport.height * outputScale);
  fsPdfCanvasEl.style.width = `${Math.floor(viewport.width)}px`;
  fsPdfCanvasEl.style.height = `${Math.floor(viewport.height)}px`;

  ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);
  await page.render({ canvasContext: ctx, viewport }).promise;

  currentPageNum = pageNum;
  fsPageBadgeEl.textContent = `${currentPageNum} / ${activePdfDoc.numPages}`;
  fsDocSubtitleEl.textContent = `Página ${currentPageNum} de ${activePdfDoc.numPages}`;
  fsPrevPageBtn.disabled = currentPageNum <= 1;
  fsNextPageBtn.disabled = currentPageNum >= activePdfDoc.numPages;
}

async function openFullscreenReader(file, initialTool = null) {
  if (!file) return;
  if (!window.pdfjsLib) {
    showFeedback("PDF.js não carregou. Verifique a conexão com a internet.");
    return;
  }

  showFeedback("");
  zoomStepIndex = 0;
  currentRotation = initialTool === "rotate" ? 90 : 0;
  hasRotationEdit = currentRotation !== 0;
  fsZoomLabelEl.textContent = "Zoom 100%";
  fsReaderEl.classList.remove("immersive");
  fsPageDrawerEl.classList.add("hidden");

  fsDocTitleEl.textContent = `${file.name} (${formatSizeKb(file.size)})`;
  fsDocSubtitleEl.textContent = "Carregando...";
  fsReaderEl.classList.remove("hidden");
  document.body.classList.add("no-scroll");

  try {
    const buffer = await file.arrayBuffer();
    const loadingTask = window.pdfjsLib.getDocument({ data: buffer });
    activePdfDoc = await loadingTask.promise;

    await renderFullscreenPage(1);
    logHistory(`Leitura — ${file.name}`);

    if (initialTool === "extract") {
      openPageDrawer("extract");
    } else if (initialTool === "remove") {
      openPageDrawer("remove");
    } else if (initialTool === "rotate") {
      logHistory(`Girar (90°) — ${file.name}`);
    }
  } catch (err) {
    closeFullscreenReader();
    showFeedback(`Erro ao abrir PDF: ${err.message || err}`);
  }
}

function closeFullscreenReader() {
  fsReaderEl.classList.add("hidden");
  fsReaderEl.classList.remove("immersive");
  fsPageDrawerEl.classList.add("hidden");
  document.body.classList.remove("no-scroll");
}

fsCanvasStageEl.addEventListener("click", () => {
  fsReaderEl.classList.toggle("immersive");
});

fsBackBtn.addEventListener("click", closeFullscreenReader);

fsPrevPageBtn.addEventListener("click", () => {
  if (currentPageNum > 1) renderFullscreenPage(currentPageNum - 1);
});

fsNextPageBtn.addEventListener("click", () => {
  if (activePdfDoc && currentPageNum < activePdfDoc.numPages) {
    renderFullscreenPage(currentPageNum + 1);
  }
});

fsZoomBtn.addEventListener("click", async () => {
  zoomStepIndex = (zoomStepIndex + 1) % zoomLevels.length;
  const pct = Math.round(zoomLevels[zoomStepIndex] * 100);
  fsZoomLabelEl.textContent = `Zoom ${pct}%`;
  await renderFullscreenPage(currentPageNum);
});

fsRotateBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  if (!activePdfDoc || !file) return;

  currentRotation = (currentRotation + 90) % 360;
  hasRotationEdit = currentRotation !== 0;

  await renderFullscreenPage(currentPageNum);
  logHistory(`Girar (${currentRotation}°) — ${file.name}`);
});

fsExtractBtn.addEventListener("click", () => {
  if (!fsPageDrawerEl.classList.contains("hidden") && drawerMode === "extract") {
    fsPageDrawerEl.classList.add("hidden");
    return;
  }
  openPageDrawer("extract");
});

fsPageDrawerCloseBtn.addEventListener("click", () => {
  fsPageDrawerEl.classList.add("hidden");
});

fsPageDrawerConfirmBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  const rawParam = fsPageDrawerInputEl.value.trim();
  if (!file || !rawParam || !activePdfDoc) return;

  try {
    let pagesToExtract = rawParam;
    let suffix = "_extraido.pdf";

    if (drawerMode === "remove") {
      pagesToExtract = parsePagesToKeep(rawParam, activePdfDoc.numPages);
      suffix = "_editado.pdf";
    }

    await processSingleFileAction(
      file,
      "extract_pages",
      pagesToExtract,
      `${file.name.replace(/\.pdf$/i, "")}${suffix}`
    );
    fsPageDrawerEl.classList.add("hidden");
  } catch (err) {
    fsDocSubtitleEl.textContent = err.message || String(err);
  }
});

fsSaveBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  if (!file) return;

  if (hasRotationEdit && currentRotation !== 0) {
    await processSingleFileAction(
      file,
      "rotate",
      String(currentRotation),
      `${file.name.replace(/\.pdf$/i, "")}_girado.pdf`
    );
  } else {
    triggerDirectDownload(file, file.name);
  }
});

fsDownloadBtn.addEventListener("click", () => {
  const file = getSelectedFile();
  if (file) triggerDirectDownload(file, file.name);
});

fsShareBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  if (!file) return;

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: file.name,
        files: [file]
      });
      return;
    } catch (_) {}
  }
  triggerDirectDownload(file, file.name);
});

function triggerDirectDownload(blobOrFile, filename) {
  const url = URL.createObjectURL(blobOrFile);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function processSingleFileAction(file, action, param, outName) {
  const formData = new FormData();
  formData.append("files", file);
  formData.append("action", action);
  formData.append("param", param);
  formData.append("output_name", outName);

  try {
    fsDocSubtitleEl.textContent = "Processando...";
    const res = await fetch(`${API_BASE_URL}/api/process`, {
      method: "POST",
      body: formData
    });

    if (!res.ok) {
      const errPayload = await res.json().catch(() => ({}));
      throw new Error(errPayload.detail || `Erro HTTP ${res.status}`);
    }

    const blob = await res.blob();
    triggerDirectDownload(blob, outName);

    const updatedFile = new File([blob], outName, { type: "application/pdf" });
    if (selectedIndex >= 0) {
      queuedFiles[selectedIndex] = updatedFile;
      renderQueue();
    }

    currentRotation = 0;
    hasRotationEdit = false;

    const newBuffer = await blob.arrayBuffer();
    const loadingTask = window.pdfjsLib.getDocument({ data: newBuffer });
    activePdfDoc = await loadingTask.promise;
    fsDocTitleEl.textContent = `${outName} (${formatSizeKb(blob.size)})`;
    await renderFullscreenPage(1);

    logHistory(`Salvar (${outName})`);
  } catch (err) {
    fsDocSubtitleEl.textContent = `Erro: ${err.message || err}`;
  }
}

async function mergeQueuedFiles() {
  if (queuedFiles.length < 2) {
    pendingToolAction = "merge";
    showFeedback("Selecione pelo menos 2 arquivos PDF para juntar.", true);
    pdfInputEl.click();
    return;
  }

  const outName = "pdf_flow_unido.pdf";
  const formData = new FormData();
  queuedFiles.forEach((f) => formData.append("files", f));
  formData.append("action", "merge");
  formData.append("param", "");
  formData.append("output_name", outName);

  try {
    showFeedback("");
    mergeQueueBtn.disabled = true;
    mergeQueueBtn.textContent = "Juntando arquivos...";

    const res = await fetch(`${API_BASE_URL}/api/process`, {
      method: "POST",
      body: formData
    });

    if (!res.ok) {
      const errPayload = await res.json().catch(() => ({}));
      throw new Error(errPayload.detail || `Erro HTTP ${res.status}`);
    }

    const blob = await res.blob();
    triggerDirectDownload(blob, outName);

    const mergedFile = new File([blob], outName, { type: "application/pdf" });
    queuedFiles.push(mergedFile);
    selectFileAt(queuedFiles.length - 1);

    logHistory(`Juntar (${queuedFiles.length - 1} arquivos) → ${outName}`);
    showFeedback(`Arquivo "${outName}" criado e baixado com sucesso!`, true);
  } catch (err) {
    showFeedback(`Erro ao juntar PDFs: ${err.message || err}`);
  } finally {
    mergeQueueBtn.disabled = false;
    renderQueue();
  }
}

/* =========================================================
   ATALHOS DA GRADE 2x2 & UPLOAD
   ========================================================= */

function triggerQuickTool(toolName) {
  if (toolName === "merge") {
    mergeQueuedFiles();
    return;
  }

  const file = getSelectedFile();
  if (file) {
    openFullscreenReader(file, toolName);
    return;
  }

  pendingToolAction = toolName;
  pdfInputEl.click();
}

uploadDropzoneBtn.addEventListener("click", () => {
  pendingToolAction = null;
  pdfInputEl.click();
});

toolMergeBtn.addEventListener("click", () => triggerQuickTool("merge"));
toolExtractBtn.addEventListener("click", () => triggerQuickTool("extract"));
toolRotateBtn.addEventListener("click", () => triggerQuickTool("rotate"));
toolRemovePagesBtn.addEventListener("click", () => triggerQuickTool("remove"));
mergeQueueBtn.addEventListener("click", mergeQueuedFiles);

function isPdfFile(file) {
  return Boolean(file) && (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

async function handleFilesSelected(files) {
  if (!files || !files.length) return;

  const validFiles = files.filter(isPdfFile);
  if (!validFiles.length) {
    showFeedback("Selecione apenas arquivos PDF válidos.");
    pdfInputEl.value = "";
    pendingToolAction = null;
    return;
  }

  showFeedback("");
  const firstNewIndex = queuedFiles.length;
  validFiles.forEach((file) => queuedFiles.push(file));
  pdfInputEl.value = "";

  selectFileAt(firstNewIndex);

  const actionToRun = pendingToolAction;
  pendingToolAction = null;

  if (actionToRun === "merge") {
    if (queuedFiles.length >= 2) {
      await mergeQueuedFiles();
    } else {
      showFeedback("Adicione mais 1 PDF para juntar os documentos.", true);
    }
  } else if (actionToRun && queuedFiles[firstNewIndex]) {
    await openFullscreenReader(queuedFiles[firstNewIndex], actionToRun);
  }
}

pdfInputEl.addEventListener("change", async () => {
  const files = Array.from(pdfInputEl.files || []);
  await handleFilesSelected(files);
});

window.addEventListener("resize", () => {
  if (activePdfDoc && !fsReaderEl.classList.contains("hidden")) {
    renderFullscreenPage(currentPageNum);
  }
});

clearHistoryBtn.addEventListener("click", () => {
  historyEl.innerHTML = "";
});

navBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    navBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    const target = btn.dataset.target;
    viewFlowEl.classList.toggle("hidden", target !== "flow");
    viewHistoryEl.classList.toggle("hidden", target !== "history");
  });
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", {
        updateViaCache: "none"
      });
      await reg.update();
    } catch (_) {}
  });
}

renderQueue();
