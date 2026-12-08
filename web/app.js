const API_BASE_URL = "http://127.0.0.1:8001";

const pdfInputEl = document.getElementById("pdfInput");
const addPdfBtn = document.getElementById("addPdfBtn");
const queueEl = document.getElementById("pdfQueue");
const activeDocInfoEl = document.getElementById("activeDocInfo");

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
const pdfViewerBoxEl = document.getElementById("pdfViewerBox");
const pdfCanvasEl = document.getElementById("pdfCanvas");
const prevPageBtn = document.getElementById("prevPageBtn");
const nextPageBtn = document.getElementById("nextPageBtn");
const pageIndicatorEl = document.getElementById("pageIndicator");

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
    hint: "Informe números ou intervalos de páginas a manter (vazio = todas)."
  },
  remove_pages: {
    label: "Remover páginas",
    placeholder: "Ex.: 2 ou 1, 4",
    hint: "Informe números ou intervalos de páginas a remover."
  },
  merge: {
    label: "Juntar fila",
    placeholder: "Não exige parâmetro",
    hint: "Une todos os PDFs na ordem da fila."
  }
};

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

const queuedFiles = [];
let activePdfDoc = null;
let currentPageNum = 1;
let currentRotation = 0;
let hasEdits = false;
let lastEditAction = "rotate";
let lastEditParam = "90";
let isSaving = false;

function formatSizeKb(bytes) {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function logHistory(text) {
  const li = document.createElement("li");
  const span = document.createElement("span");
  span.textContent = text;
  li.appendChild(span);
  historyEl.prepend(li);
}

function syncSaveState() {
  confirmSaveBtn.disabled = isSaving || !hasEdits || queuedFiles.length === 0;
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

async function renderPdfPage(pageNum) {
  if (!activePdfDoc) return;

  const page = await activePdfDoc.getPage(pageNum);
  const containerWidth = pdfCanvasEl.parentElement ? pdfCanvasEl.parentElement.clientWidth - 2 : 360;
  const baseViewport = page.getViewport({ scale: 1, rotation: currentRotation });
  const fitScale = Math.min(2, Math.max(0.6, containerWidth / baseViewport.width));
  const viewport = page.getViewport({ scale: fitScale, rotation: currentRotation });
  const ctx = pdfCanvasEl.getContext("2d");

  pdfCanvasEl.width = viewport.width;
  pdfCanvasEl.height = viewport.height;

  await page.render({ canvasContext: ctx, viewport }).promise;
  currentPageNum = pageNum;
  pageIndicatorEl.textContent = `Página ${currentPageNum} de ${activePdfDoc.numPages}`;
  prevPageBtn.disabled = currentPageNum <= 1;
  nextPageBtn.disabled = currentPageNum >= activePdfDoc.numPages;
}

async function loadPdfBuffer(buffer, labelText, historyEntry) {
  if (!window.pdfjsLib) {
    outputBoxEl.textContent = "Biblioteca PDF.js não carregada. Verifique a conexão.";
    return;
  }

  const loadingTask = window.pdfjsLib.getDocument({ data: buffer });
  activePdfDoc = await loadingTask.promise;

  pdfViewerBoxEl.classList.remove("hidden");
  await renderPdfPage(1);

  if (labelText) {
    activeDocInfoEl.textContent = labelText;
  }
  if (historyEntry) {
    logHistory(historyEntry);
  }
}

async function openPdfAutomatically(file) {
  if (!file) return;

  currentRotation = 0;
  hasEdits = false;
  syncSaveState();

  const info = `Arquivo ativo: ${file.name} (${formatSizeKb(file.size)})`;
  activeDocInfoEl.textContent = info;
  outputBoxEl.textContent = `Abrindo "${file.name}" automaticamente...`;

  try {
    const buffer = await file.arrayBuffer();
    await loadPdfBuffer(buffer, info, `Leitura automática — ${file.name}`);

    outputBoxEl.textContent = [
      `Leitura automática: ${file.name}`,
      `Páginas: ${activePdfDoc.numPages}`,
      "Salvar bloqueado até você aplicar uma edição."
    ].join("\n");
  } catch (err) {
    pdfViewerBoxEl.classList.add("hidden");
    outputBoxEl.textContent = `Erro ao ler "${file.name}": ${err.message || err}`;
  }
}

function renderQueue() {
  queueEl.innerHTML = "";

  if (!queuedFiles.length) {
    const emptyLi = document.createElement("li");
    emptyLi.textContent = "Nenhum PDF na fila.";
    queueEl.appendChild(emptyLi);
    hasEdits = false;
    syncSaveState();
    syncEditActionUX();
    return;
  }

  queuedFiles.forEach((file, index) => {
    const li = document.createElement("li");

    const labelSpan = document.createElement("span");
    labelSpan.textContent = `${index + 1}. ${file.name} (${formatSizeKb(file.size)})`;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-btn";
    removeBtn.textContent = "Remover";
    removeBtn.addEventListener("click", async () => {
      const wasFirst = index === 0;
      queuedFiles.splice(index, 1);
      renderQueue();

      if (wasFirst) {
        if (queuedFiles.length) {
          await openPdfAutomatically(queuedFiles[0]);
        } else {
          activePdfDoc = null;
          hasEdits = false;
          syncSaveState();
          activeDocInfoEl.textContent = "Nenhum PDF carregado no editor.";
          pdfViewerBoxEl.classList.add("hidden");
          outputBoxEl.textContent = "Selecione um PDF para abrir a leitura automaticamente.";
        }
      }
    });

    li.appendChild(labelSpan);
    li.appendChild(removeBtn);
    queueEl.appendChild(li);
  });

  syncSaveState();
  syncEditActionUX();
}

function isPdfFile(file) {
  return Boolean(file) && (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}


async function handleFilesSelected(files) {
  if (!files || !files.length) return;

  const targetFile = files[0];
  files.forEach((file) => queuedFiles.push(file));
  renderQueue();
  pdfInputEl.value = "";

  await openPdfAutomatically(targetFile);
}

pdfInputEl.addEventListener("change", async () => {
  const files = Array.from(pdfInputEl.files || []);
  await handleFilesSelected(files);
});

addPdfBtn.addEventListener("click", async () => {
  const files = Array.from(pdfInputEl.files || []);
  if (files.length) {
    await handleFilesSelected(files);
  } else {
    pdfInputEl.click();
  }
});

editActionEl.addEventListener("change", syncEditActionUX);

toolBtns.forEach((btn) => {
  btn.addEventListener("click", () => setEditorTool(btn.dataset.tool));
});

applyEditBtn.addEventListener("click", async () => {
  if (!queuedFiles.length) {
    outputBoxEl.textContent = "Adicione um PDF primeiro para editar.";
    return;
  }

  const action = editActionEl.value;
  const meta = editActionMeta[action] || editActionMeta.rotate;
  const param = action === "merge" ? "" : editParamEl.value.trim() || (action === "rotate" ? "90" : "");

  lastEditAction = action;
  lastEditParam = param;
  hasEdits = true;
  syncSaveState();

  if (action === "rotate" && activePdfDoc) {
    const angle = Number(param);
    currentRotation = [90, 180, 270].includes(angle)
      ? (currentRotation + angle) % 360
      : (currentRotation + 90) % 360;
    await renderPdfPage(currentPageNum);
  }

  outputBoxEl.textContent = [
    `Edição pronta: ${meta.label}`,
    `Parâmetro: ${param || "Padrão"}`,
    "Salvar liberado. Abra a aba Salvar para gerar e baixar."
  ].join("\n");

  logHistory(`Editar (${meta.label}) — ${queuedFiles[0].name}`);
});

confirmSaveBtn.addEventListener("click", async () => {
  if (!hasEdits || !queuedFiles.length || isSaving) {
    outputBoxEl.textContent = "Aplique uma edição antes de salvar o arquivo.";
    return;
  }

  const rawName = (saveNameEl.value.trim() || "pdf_flow_editado.pdf").replace(/\.pdf$/i, "");
  const outName = `${rawName}.pdf`;

  const formData = new FormData();
  queuedFiles.forEach((file) => formData.append("files", file));
  formData.append("action", lastEditAction);
  formData.append("param", lastEditParam);
  formData.append("output_name", outName);

  isSaving = true;
  syncSaveState();
  outputBoxEl.textContent = `Gerando "${outName}" no servidor...`;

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
    const savedBuffer = await blob.arrayBuffer();

    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = outName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(downloadUrl);

    currentRotation = 0;
    await loadPdfBuffer(savedBuffer, `Arquivo salvo: ${outName} (${formatSizeKb(blob.size)})`, `Salvar (${outName})`);

    hasEdits = false;
    isSaving = false;
    syncSaveState();

    outputBoxEl.textContent = [
      `Salvo e baixado: ${outName}`,
      `Total de páginas final: ${activePdfDoc ? activePdfDoc.numPages : "-"}`,
      "Prévia atualizada com o resultado final."
    ].join("\n");
  } catch (err) {
    isSaving = false;
    syncSaveState();
    outputBoxEl.textContent = `Falha ao salvar: ${err.message || err}`;
  }
});

prevPageBtn.addEventListener("click", () => {
  if (currentPageNum > 1) renderPdfPage(currentPageNum - 1);
});

nextPageBtn.addEventListener("click", () => {
  if (activePdfDoc && currentPageNum < activePdfDoc.numPages) {
    renderPdfPage(currentPageNum + 1);
  }
});

window.addEventListener("resize", () => {
  if (activePdfDoc && !pdfViewerBoxEl.classList.contains("hidden")) {
    renderPdfPage(currentPageNum);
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
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
renderQueue();
syncSaveState();
syncEditActionUX();

