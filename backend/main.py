from io import BytesIO
from pathlib import Path
import re
from typing import List

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pypdf import PdfReader, PdfWriter




HERE = Path(__file__).resolve()
CANDIDATE_DIRS = [
    HERE.parent.parent / "web",
    HERE.parent.parent.parent / "web",
    HERE.parent,
]
WEB_DIR = next((p for p in CANDIDATE_DIRS if (p / "index.html").exists()), HERE.parent.parent / "web")
INDEX_FILE = WEB_DIR / "index.html"
PRIVACY_FILE = WEB_DIR / "privacidade.html"

app = FastAPI(title="PDF Flow API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/privacidade")
async def privacy_policy():
    return FileResponse(PRIVACY_FILE, media_type="text/html")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def parse_page_numbers(expr: str, total_pages: int) -> List[int]:
    cleaned = expr.strip()
    if not cleaned:
        return list(range(total_pages))

    indices: List[int] = []
    for part in cleaned.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            bounds = part.split("-", 1)
            try:
                start = int(bounds[0].strip())
                end = int(bounds[1].strip())
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=f"Intervalo inválido: '{part}'") from exc
            if start < 1 or end < start or end > total_pages:
                raise HTTPException(
                    status_code=400,
                    detail=f"Intervalo fora do limite (1..{total_pages}): '{part}'",
                )
            indices.extend(range(start - 1, end))
        else:
            try:
                page = int(part)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=f"Página inválida: '{part}'") from exc
            if page < 1 or page > total_pages:
                raise HTTPException(
                    status_code=400,
                    detail=f"Página fora do limite (1..{total_pages}): {page}",
                )
            indices.append(page - 1)

    return indices


def parse_rotation_angle(param: str) -> int:
    match = re.search(r"-?\d+", param or "")
    angle = int(match.group()) if match else 90
    if angle not in (90, 180, 270, -90, -180, -270):
        raise HTTPException(status_code=400, detail="Ângulo inválido. Use 90, 180 ou 270.")
    return angle % 360


@app.get("/.well-known/assetlinks.json")
async def well_known_assetlinks():
    return JSONResponse(
        content=[
            {
                "relation": ["delegate_permission/common.handle_all_urls"],
                "target": {
                    "namespace": "android_app",
                    "package_name": "com.onrender.pdf_flow_fw7l.twa",
                    "sha256_cert_fingerprints": [
                        "B6:6B:50:63:DC:00:0F:44:95:32:BF:E6:B7:5D:A3:61:61:CC:46:E8:7F:B2:FC:07:A2:E7:93:72:05:1A:54:49"
                    ],
                },
            }
        ],
        media_type="application/json",
    )


@app.get("/")
async def serve_home():
    if INDEX_FILE.exists():
        return FileResponse(INDEX_FILE)
    return JSONResponse(
        status_code=200,
        content={"status": "ok", "message": "index.html não encontrado", "checked": str(INDEX_FILE)},
    )


@app.post("/api/process")
async def process_pdf(
    files: List[UploadFile] = File(...),
    action: str = Form(...),
    param: str = Form(""),
    output_name: str = Form("pdf_flow_editado.pdf"),
):
    if not files:
        raise HTTPException(status_code=400, detail="Nenhum arquivo PDF enviado.")

    writer = PdfWriter()

    if action == "merge":
        for upload in files:
            content = await upload.read()
            reader = PdfReader(BytesIO(content))
            for page in reader.pages:
                writer.add_page(page)

    elif action == "rotate":
        content = await files[0].read()
        reader = PdfReader(BytesIO(content))
        angle = parse_rotation_angle(param)
        for page in reader.pages:
            page.rotate(angle)
            writer.add_page(page)

    elif action == "extract_pages":
        content = await files[0].read()
        reader = PdfReader(BytesIO(content))
        selected = parse_page_numbers(param, len(reader.pages))
        for idx in selected:
            writer.add_page(reader.pages[idx])

    elif action == "remove_pages":
        content = await files[0].read()
        reader = PdfReader(BytesIO(content))
        to_remove = set(parse_page_numbers(param, len(reader.pages)))
        for idx, page in enumerate(reader.pages):
            if idx not in to_remove:
                writer.add_page(page)

    else:
        raise HTTPException(status_code=400, detail=f"Ação não suportada: '{action}'")

    if len(writer.pages) == 0:
        raise HTTPException(status_code=400, detail="O PDF resultante não possui páginas.")

    out_buffer = BytesIO()
    writer.write(out_buffer)
    out_buffer.seek(0)

    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", output_name.strip() or "pdf_flow_editado.pdf")
    if not safe_name.lower().endswith(".pdf"):
        safe_name += ".pdf"

    return StreamingResponse(
        out_buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


if WEB_DIR.exists():
    app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True), name="web")
