const API_BASE_URL = window.location.origin;

const pdfInputEl = document.getElementById("pdfInput");
const queueCardEl = document.getElementById("queueCard");
const queueCountBadgeEl = document.getElementById("queueCountBadge");
const queueEl = document.getElementById("pdfQueue");
const activeDocInfoEl = document.getElementById("activeDocInfo");
const openSelectedBtn = document.getElementById("openSelectedBtn");

const toolBtns = document.querySelectorAll(".tool-btn");
const editBarEl = document.getElementById("editBar");
const saveBarEl = document.getElementById("saveBar");

const editActionEl = document.getElementById("editAction");
const editParamEl = document.getElementById("editParam");
const editParamHintEl = document.getElementById("editParamHint");
const applyEditBtn = document.getElementById("applyEditBtn");
const saveNameEl = document.getElementById("saveName");
const confirmSaveBtn = document.getElementById("confirmSaveBtn");
const outputBoxEl = document.getElementById("outputBox");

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

const fsExtractDrawerEl = document.getElementById("fsExtractDrawer");
const fsExtractInputEl = document.getElementById("fsExtractInput");
const fsExtractConfirmBtn = document.getElementById("fsExtractConfirmBtn");
const fsExtractCloseBtn = document.getElementById("fsExtractCloseBtn");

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

const editActionMeta = {
  rotate: {
    label: "Girar 90° horário",
    placeholder: "Ex.: 90, 180 ou 270",
    hint: "Padrão: 90° horário em todas as páginas."
  },
  extract_pages: {
    label: "Extrair páginas",
    placeholder: "Ex.: 1, 3-4",
    hint: "Números ou intervalos a manter (vazio = todas)."
  },
  remove_pages: {
    label: "Remover páginas",
    placeholder: "Ex.: 2 ou 1, 4",
    hint: "Números ou intervalos a remover."
  },
  merge: {
    label: "Juntar toda a fila",
    placeholder: "Não exige parâmetro",
    hint: "Une todos os PDFs na ordem da fila."
  }
};

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

const queuedFiles = [];
let selectedIndex = -1;

let activePdfDoc = null;
let currentPageNum = 1;
let currentRotation = 0;
let zoomLevels = [1, 1.3, 1.65];
let zoomStepIndex = 0;

let hasEdits = false;
let lastEditAction = "rotate";
let lastEditParam = "90";
let isSaving = false;

function formatSizeKb(bytes) {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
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

function syncSaveState() {
  const file = getSelectedFile();
  confirmSaveBtn.disabled = isSaving || !hasEdits || !file;
  confirmSaveBtn.textContent = isSaving ? "Salvando..." : "Salvar";
}

function syncEditActionUX() {
  const meta = editActionMeta[editActionEl.value] || editActionMeta.rotate;
  editParamEl.placeholder = meta.placeholder;
  editParamEl.disabled = editActionEl.value === "merge";
  if (editActionEl.value === "merge") {
    editParamEl.value = "";
    editParamHintEl.textContent = `${meta.hint} (${queuedFiles.length} arquivo(s) na fila).`;
  } else {
    editParamHintEl.textContent = meta.hint;
  }
}

function setEditorTool(tool) {
  toolBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tool === tool);
  });

  editBarEl.classList.toggle("hidden", tool !== "edit");
  saveBarEl.classList.toggle("hidden", tool !== "save");
  if (tool === "edit") {
    syncEditActionUX();
  }
  syncSaveState();
}

function updateSelectedInfoUI() {
  const file = getSelectedFile();
  if (!file) {
    activeDocInfoEl.textContent = "Nenhum PDF selecionado.";
    openSelectedBtn.disabled = true;
    return;
  }

  activeDocInfoEl.textContent = `Selecionado: ${file.name} (${formatSizeKb(file.size)})`;
  openSelectedBtn.disabled = false;
  saveNameEl.value = `${file.name.replace(/\.pdf$/i, "")}_editado.pdf`;
}

function selectFileAt(index) {
  if (index < 0 || index >= queuedFiles.length) {
    selectedIndex = -1;
  } else {
    selectedIndex = index;
  }
  hasEdits = false;
  currentRotation = 0;
  renderQueue();
  updateSelectedInfoUI();
  syncSaveState();

  const file = getSelectedFile();
  if (file) {
    outputBoxEl.textContent = `Arquivo ativo: ${file.name}. Toque em "Abrir" para visualizar em tela inteira.`;
  }
}

function renderQueue() {
  queueEl.innerHTML = "";
  queueCardEl.classList.toggle("hidden", queuedFiles.length === 0);
  queueCountBadgeEl.textContent =
    queuedFiles.length === 1 ? "1 arquivo" : `${queuedFiles.length} arquivos`;

  if (!queuedFiles.length) {
    selectedIndex = -1;
    hasEdits = false;
    updateSelectedInfoUI();
    syncSaveState();
    syncEditActionUX();
    return;
  }

  queuedFiles.forEach((file, index) => {
    const li = document.createElement("li");
    if (index === selectedIndex) {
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
    sizeSpan.textContent =
      index === selectedIndex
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
      if (selectedIndex !== index) {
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
        outputBoxEl.textContent = 'Adicione um PDF acima e clique em "Abrir" para visualizar em tela cheia.';
      } else if (selectedIndex >= queuedFiles.length) {
        selectedIndex = queuedFiles.length - 1;
      } else if (index < selectedIndex) {
        selectedIndex -= 1;
      }

      renderQueue();
      updateSelectedInfoUI();
      syncSaveState();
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

  syncSaveState();
  syncEditActionUX();
}

/* =========================================================
   LEITOR EM TELA INTEIRA + MODO IMERSIVO
   ========================================================= */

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

async function openFullscreenReader(file) {
  if (!file) return;
  if (!window.pdfjsLib) {
    outputBoxEl.textContent = "PDF.js não carregou. Verifique a conexão.";
    return;
  }

  zoomStepIndex = 0;
  fsZoomLabelEl.textContent = "Zoom 100%";
  fsReaderEl.classList.remove("immersive");
  fsExtractDrawerEl.classList.add("hidden");

  fsDocTitleEl.textContent = `${file.name} (${formatSizeKb(file.size)})`;
  fsDocSubtitleEl.textContent = "Carregando...";
  fsReaderEl.classList.remove("hidden");
  document.body.classList.add("no-scroll");

  try {
    const buffer = await file.arrayBuffer();
    const loadingTask = window.pdfjsLib.getDocument({ data: buffer });
    activePdfDoc = await loadingTask.promise;

    await renderFullscreenPage(1);
    logHistory(`Leitura em tela cheia — ${file.name}`);
  } catch (err) {
    closeFullscreenReader();
    outputBoxEl.textContent = `Erro ao abrir PDF: ${err.message || err}`;
  }
}

function closeFullscreenReader() {
  fsReaderEl.classList.add("hidden");
  fsReaderEl.classList.remove("immersive");
  fsExtractDrawerEl.classList.add("hidden");
  document.body.classList.remove("no-scroll");
}

// Toque único na área central alterna o Modo Imersivo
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

// Botão Zoom (cicla 100% -> 130% -> 165%)
fsZoomBtn.addEventListener("click", async () => {
  zoomStepIndex = (zoomStepIndex + 1) % zoomLevels.length;
  const pct = Math.round(zoomLevels[zoomStepIndex] * 100);
  fsZoomLabelEl.textContent = `Zoom ${pct}%`;
  await renderFullscreenPage(currentPageNum);
});

// Botão Girar (gira 90° na hora e marca edição pronta para salvar)
fsRotateBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  if (!activePdfDoc || !file) return;

  currentRotation = (currentRotation + 90) % 360;
  lastEditAction = "rotate";
  lastEditParam = String(currentRotation === 0 ? 360 : currentRotation);
  hasEdits = currentRotation !== 0;
  syncSaveState();

  await renderFullscreenPage(currentPageNum);
  logHistory(`Girar (${currentRotation}°) — ${file.name}`);
});

// Botão Extrair (abre gaveta rápida dentro do leitor)
fsExtractBtn.addEventListener("click", () => {
  fsExtractDrawerEl.classList.toggle("hidden");
  if (!fsExtractDrawerEl.classList.contains("hidden")) {
    fsExtractInputEl.focus();
  }
});

fsExtractCloseBtn.addEventListener("click", () => {
  fsExtractDrawerEl.classList.add("hidden");
});

fsExtractConfirmBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  const pagesParam = fsExtractInputEl.value.trim();
  if (!file || !pagesParam) return;

  await processSingleFileAction(file, "extract_pages", pagesParam, `${file.name.replace(/\.pdf$/i, "")}_extraido.pdf`);
  fsExtractDrawerEl.classList.add("hidden");
});

// Botão Salvar no rodapé do leitor
fsSaveBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  if (!file) return;

  if (hasEdits && currentRotation !== 0) {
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

// Botão Baixar no topo do leitor
fsDownloadBtn.addEventListener("click", () => {
  const file = getSelectedFile();
  if (file) triggerDirectDownload(file, file.name);
});

// Botão Compartilhar no topo do leitor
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
    } catch (_) {
      // Usuário cancelou ou navegador bloqueou share de arquivo
    }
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
      updateSelectedInfoUI();
    }

    currentRotation = 0;
    hasEdits = false;
    syncSaveState();

    const newBuffer = await blob.arrayBuffer();
    const loadingTask = window.pdfjsLib.getDocument({ data: newBuffer });
    activePdfDoc = await loadingTask.promise;
    fsDocTitleEl.textContent = `${outName} (${formatSizeKb(blob.size)})`;
    await renderFullscreenPage(1);

    logHistory(`Salvar (${outName})`);
    outputBoxEl.textContent = `Arquivo salvo: ${outName}`;
  } catch (err) {
    fsDocSubtitleEl.textContent = `Erro: ${err.message || err}`;
    outputBoxEl.textContent = `Falha ao processar: ${err.message || err}`;
  }
}

/* =========================================================
   CONTROLES DA TELA PRINCIPAL
   ========================================================= */

function isPdfFile(file) {
  return Boolean(file) && (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

function handleFilesSelected(files) {
  if (!files || !files.length) return;

  const validFiles = files.filter(isPdfFile);
  if (!validFiles.length) {
    outputBoxEl.textContent = "Selecione um arquivo PDF válido.";
    pdfInputEl.value = "";
    return;
  }

  const firstNewIndex = queuedFiles.length;
  validFiles.forEach((file) => queuedFiles.push(file));
  pdfInputEl.value = "";

  selectFileAt(firstNewIndex);
}

pdfInputEl.addEventListener("change", () => {
  const files = Array.from(pdfInputEl.files || []);
  handleFilesSelected(files);
});

openSelectedBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  if (file) {
    await openFullscreenReader(file);
  }
});

editActionEl.addEventListener("change", syncEditActionUX);

toolBtns.forEach((btn) => {
  btn.addEventListener("click", () => setEditorTool(btn.dataset.tool));
});

applyEditBtn.addEventListener("click", () => {
  const file = getSelectedFile();
  if (!file) {
    outputBoxEl.textContent = "Selecione um PDF na fila primeiro.";
    return;
  }

  const action = editActionEl.value;
  const meta = editActionMeta[action] || editActionMeta.rotate;
  const param = action === "merge" ? "" : editParamEl.value.trim() || (action === "rotate" ? "90" : "");

  lastEditAction = action;
  lastEditParam = param;
  hasEdits = true;
  syncSaveState();

  outputBoxEl.textContent = `${meta.label} configurado para "${file.name}". Vá em Salvar.`;
  logHistory(`Editar (${meta.label}) — ${file.name}`);
});

confirmSaveBtn.addEventListener("click", async () => {
  const file = getSelectedFile();
  if (!hasEdits || !file || isSaving) {
    outputBoxEl.textContent = "Aplique uma edição antes de salvar.";
    return;
  }

  const rawName = (saveNameEl.value.trim() || "pdf_flow_editado.pdf").replace(/\.pdf$/i, "");
  const outName = `${rawName}.pdf`;

  const formData = new FormData();
  if (lastEditAction === "merge") {
    queuedFiles.forEach((f) => formData.append("files", f));
  } else {
    formData.append("files", file);
  }
  formData.append("action", lastEditAction);
  formData.append("param", lastEditParam);
  formData.append("output_name", outName);

  isSaving = true;
  syncSaveState();
  outputBoxEl.textContent = `Gerando ${outName}...`;

  try {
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

    logHistory(`Salvar (${outName})`);
    hasEdits = false;
    isSaving = false;
    syncSaveState();

    outputBoxEl.textContent = `Baixado: ${outName} (${formatSizeKb(blob.size)})`;
  } catch (err) {
    isSaving = false;
    syncSaveState();
    outputBoxEl.textContent = `Falha ao salvar: ${err.message || err}`;
  }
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
  window.addEventListener("load", () => {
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
  });
}

renderQueue();
updateSelectedInfoUI();
syncSaveState();
syncEditActionUX();
