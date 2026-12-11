import logging
from contextlib import asynccontextmanager
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, Header, UploadFile, File, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import models, schemas, content_utils
from .database import Base, engine, get_db

logger = logging.getLogger("docedit")

Base.metadata.create_all(bind=engine)

SEED_USERS = [
    {"name": "Alice Chen", "email": "alice@docedit.test"},
    {"name": "Bob Martin", "email": "bob@docedit.test"},
    {"name": "Priya Nair", "email": "priya@docedit.test"},
]


def seed_users():
    db = next(get_db())
    try:
        for u in SEED_USERS:
            existing = db.query(models.User).filter(models.User.email == u["email"]).first()
            if not existing:
                db.add(models.User(name=u["name"], email=u["email"]))
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_users()
    yield


app = FastAPI(title="DocEdit API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_current_user(x_user_email: Optional[str] = Header(default=None), db: Session = Depends(get_db)) -> models.User:
    """Mock auth: the frontend sends which seeded user is 'logged in' via a header.
    This keeps the demo scope reasonable while still giving real per-user access logic."""
    if not x_user_email:
        raise HTTPException(status_code=401, detail="Missing X-User-Email header (no auth session)")
    user = db.query(models.User).filter(models.User.email == x_user_email).first()
    if not user:
        raise HTTPException(status_code=401, detail="Unknown user")
    return user


def doc_to_out(doc: models.Document, current_user: models.User) -> schemas.DocumentOut:
    return schemas.DocumentOut(
        id=doc.id,
        title=doc.title,
        content=doc.content,
        owner_id=doc.owner_id,
        owner_email=doc.owner.email,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
        is_owner=doc.owner_id == current_user.id,
        shared_with=[s.user.email for s in doc.shares],
    )


def get_accessible_doc(doc_id: int, db: Session, current_user: models.User) -> models.Document:
    doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    is_owner = doc.owner_id == current_user.id
    is_shared = any(s.user_id == current_user.id for s in doc.shares)
    if not (is_owner or is_shared):
        raise HTTPException(status_code=403, detail="You don't have access to this document")
    return doc


@app.get("/api/users", response_model=List[schemas.UserOut])
def list_users(db: Session = Depends(get_db)):
    return db.query(models.User).all()


@app.get("/api/documents", response_model=List[schemas.DocumentOut])
def list_documents(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    owned = db.query(models.Document).filter(models.Document.owner_id == current_user.id)
    shared_ids = [s.document_id for s in db.query(models.DocumentShare).filter(models.DocumentShare.user_id == current_user.id)]
    shared = db.query(models.Document).filter(models.Document.id.in_(shared_ids)) if shared_ids else []
    docs = list(owned) + list(shared)
    docs.sort(key=lambda d: d.updated_at, reverse=True)
    return [doc_to_out(d, current_user) for d in docs]


@app.post("/api/documents", response_model=schemas.DocumentOut)
def create_document(payload: schemas.DocumentCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    doc = models.Document(title=payload.title or "Untitled document", owner_id=current_user.id)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc_to_out(doc, current_user)


@app.get("/api/documents/{doc_id}", response_model=schemas.DocumentOut)
def get_document(doc_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    doc = get_accessible_doc(doc_id, db, current_user)
    return doc_to_out(doc, current_user)


@app.patch("/api/documents/{doc_id}", response_model=schemas.DocumentOut)
def update_document(doc_id: int, payload: schemas.DocumentUpdate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    doc = get_accessible_doc(doc_id, db, current_user)
    if payload.title is not None:
        doc.title = payload.title
    if payload.content is not None:
        doc.content = payload.content
    db.commit()
    db.refresh(doc)
    return doc_to_out(doc, current_user)


@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the owner can delete this document")
    db.delete(doc)
    db.commit()
    return {"ok": True}


@app.post("/api/documents/{doc_id}/share", response_model=schemas.DocumentOut)
def share_document(doc_id: int, payload: schemas.ShareCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the owner can share this document")

    target = db.query(models.User).filter(models.User.email == payload.email).first()
    if not target:
        raise HTTPException(status_code=404, detail="No user with that email. Try one of the seeded accounts.")
    if target.id == current_user.id:
        raise HTTPException(status_code=400, detail="You already own this document")

    existing = db.query(models.DocumentShare).filter(
        models.DocumentShare.document_id == doc_id,
        models.DocumentShare.user_id == target.id,
    ).first()
    if not existing:
        db.add(models.DocumentShare(document_id=doc_id, user_id=target.id))
        db.commit()
        db.refresh(doc)
    return doc_to_out(doc, current_user)


@app.delete("/api/documents/{doc_id}/share/{email}", response_model=schemas.DocumentOut)
def unshare_document(doc_id: int, email: str, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the owner can modify sharing")
    target = db.query(models.User).filter(models.User.email == email).first()
    if target:
        db.query(models.DocumentShare).filter(
            models.DocumentShare.document_id == doc_id,
            models.DocumentShare.user_id == target.id,
        ).delete()
        db.commit()
        db.refresh(doc)
    return doc_to_out(doc, current_user)


ALLOWED_UPLOAD_EXT = (".txt", ".md", ".docx")


@app.post("/api/documents/upload", response_model=schemas.DocumentOut)
async def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    filename = file.filename or ""
    if not filename.lower().endswith(ALLOWED_UPLOAD_EXT):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type. Only {', '.join(ALLOWED_UPLOAD_EXT)} files can be imported.",
        )

    raw = await file.read()
    if len(raw) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 2MB for this demo).")

    if filename.lower().endswith(".docx"):
        try:
            content_json = content_utils.docx_to_tiptap_json(raw)
        except Exception:
            logger.exception("Failed to parse uploaded .docx file %r (%d bytes)", filename, len(raw))
            # A real (OLE/CFB) .doc file renamed to .docx, or any non-zip
            # content, is by far the most common cause of this -- python-docx
            # can only read the newer zip-based .docx format. Old-format
            # Word files start with the OLE magic bytes below.
            if raw[:4] == b"\xd0\xcf\x11\xe0":
                raise HTTPException(
                    status_code=400,
                    detail="This looks like an older .doc file saved with a .docx extension. "
                           "Please re-save it as .docx from Word (File > Save As > Word Document (.docx)) and upload again.",
                )
            raise HTTPException(
                status_code=400,
                detail="Could not read this .docx file. It may be corrupted, password-protected, or not a real .docx file.",
            )
    else:
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail="File must be UTF-8 text.")
        if filename.lower().endswith(".md"):
            content_json = content_utils.markdown_to_tiptap_json(text)
        else:
            content_json = content_utils.text_to_tiptap_json(text)

    title = filename.rsplit(".", 1)[0] or "Imported document"
    doc = models.Document(title=title, content=content_json, owner_id=current_user.id)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc_to_out(doc, current_user)


@app.get("/api/documents/{doc_id}/export")
def export_document(doc_id: int, format: str = "md", db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    """Stretch feature: export a document to Markdown or PDF."""
    doc = get_accessible_doc(doc_id, db, current_user)
    safe_title = (doc.title or "document").replace("/", "-")

    if format == "pdf":
        pdf_bytes = content_utils.tiptap_json_to_pdf_bytes(doc.content, title=doc.title or "Document")
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{safe_title}.pdf"'},
        )

    md = content_utils.tiptap_json_to_markdown(doc.content)
    return Response(
        content=md,
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="{safe_title}.md"'},
    )


@app.get("/api/health")
def health():
    return {"status": "ok"}
