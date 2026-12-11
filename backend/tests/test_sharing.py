"""Meaningful automated test: proves the core access-control logic the assignment
asks for — a non-owner cannot see a document until it's shared with them, and can
afterward."""
import os
import tempfile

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

    # Seed users directly against the test engine (bypassing the app's startup hook,
    # which runs against the real dev DB).
    db = TestingSessionLocal()
    for u in SEED_USERS:
        db.add(models.User(name=u["name"], email=u["email"]))
    db.commit()
    db.close()

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()
    os.remove(db_path)


def test_sharing_grants_access(client):
    owner_headers = {"X-User-Email": "alice@docedit.test"}
    other_headers = {"X-User-Email": "bob@docedit.test"}

    # Alice creates a document.
    resp = client.post("/api/documents", json={"title": "Roadmap"}, headers=owner_headers)
    assert resp.status_code == 200
    doc_id = resp.json()["id"]

    # Bob cannot access it yet.
    resp = client.get(f"/api/documents/{doc_id}", headers=other_headers)
    assert resp.status_code == 403

    # It shouldn't show up in Bob's document list either.
    resp = client.get("/api/documents", headers=other_headers)
    assert all(d["id"] != doc_id for d in resp.json())

    # Alice shares it with Bob.
    resp = client.post(
        f"/api/documents/{doc_id}/share",
        json={"email": "bob@docedit.test"},
        headers=owner_headers,
    )
    assert resp.status_code == 200
    assert "bob@docedit.test" in resp.json()["shared_with"]

    # Now Bob can access it, and it's marked as not-owned for him.
    resp = client.get(f"/api/documents/{doc_id}", headers=other_headers)
    assert resp.status_code == 200
    assert resp.json()["is_owner"] is False

    # And it shows up in Bob's list.
    resp = client.get("/api/documents", headers=other_headers)
    assert any(d["id"] == doc_id for d in resp.json())

    # Bob cannot delete it — only the owner can.
    resp = client.delete(f"/api/documents/{doc_id}", headers=other_headers)
    assert resp.status_code == 403


def test_upload_rejects_unsupported_file_type(client):
    headers = {"X-User-Email": "alice@docedit.test"}
    resp = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("image.png", b"not-a-real-image", "image/png")},
    )
    assert resp.status_code == 400
    assert "Unsupported file type" in resp.json()["detail"]
