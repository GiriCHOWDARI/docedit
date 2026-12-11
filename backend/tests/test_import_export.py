"""Meaningful automated test: proves the .docx import and Markdown/PDF export
stretch features actually work end-to-end through the real API, not just in
isolation."""
import io
import os
import tempfile

import docx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient

from app.main import app, SEED_USERS
from app.database import Base, get_db
from app import models


@pytest.fixture()
def client():
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(db_fd)

    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = TestingSessionLocal()
    for u in SEED_USERS:
        db.add(models.User(name=u["name"], email=u["email"]))
    db.commit()
    db.close()

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()
    os.remove(db_path)


def _sample_docx_bytes() -> bytes:
    d = docx.Document()
    d.add_heading("Quarterly Report", level=1)
    p = d.add_paragraph()
    p.add_run("Revenue is up this quarter.").bold = True
    d.add_paragraph("First item", style="List Bullet")
    d.add_paragraph("Second item", style="List Bullet")
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def test_docx_upload_converts_formatting(client):
    headers = {"X-User-Email": "alice@docedit.test"}
    resp = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("Quarterly Report.docx", _sample_docx_bytes(),
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["title"] == "Quarterly Report"

    # Fetch the full document and confirm the docx structure survived conversion:
    # a heading, a bold run, and a bullet list.
    resp = client.get(f"/api/documents/{body['id']}", headers=headers)
    content = resp.json()["content"]
    assert '"type": "heading"' in content or '"type":"heading"' in content
    assert '"bold"' in content
    assert "bulletList" in content


def test_export_md_and_pdf(client):
    headers = {"X-User-Email": "alice@docedit.test"}
    resp = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("notes.docx", _sample_docx_bytes(),
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    doc_id = resp.json()["id"]

    # Markdown export (default format).
    resp = client.get(f"/api/documents/{doc_id}/export", headers=headers)
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/markdown")
    assert b"Revenue is up" in resp.content

    # PDF export.
    resp = client.get(f"/api/documents/{doc_id}/export?format=pdf", headers=headers)
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/pdf"
    assert resp.content.startswith(b"%PDF")
    assert len(resp.content) > 200


def test_upload_still_rejects_unsupported_file_type(client):
    headers = {"X-User-Email": "alice@docedit.test"}
    resp = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("image.png", b"not-a-real-image", "image/png")},
    )
    assert resp.status_code == 400
    assert "Unsupported file type" in resp.json()["detail"]
