import time
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.src.app import soulseek as api
from backend.src.infra.soulseek.jobs import DownloadManager
from backend.tests.test_soulseek_jobs import GOOD, FakeTransport, cand, no_sleep


@pytest.fixture
def client(tmp_path: Path, monkeypatch):
    incoming = tmp_path / ".incoming"
    transport = FakeTransport(incoming, results={"dj koze pick up": [cand(GOOD, "a")]})
    manager = DownloadManager(
        transport, tmp_path, incoming_dir=incoming, search_window=0, search_gap=0, sleep=no_sleep
    )
    monkeypatch.setattr(api, "_manager", manager)
    monkeypatch.setattr(api, "load_config", lambda: object())

    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as test_client:
        yield test_client, manager, transport


def test_status_unconfigured(monkeypatch):
    monkeypatch.setattr(api, "_manager", None)
    monkeypatch.setattr(api, "load_config", lambda: None)
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as c:
        status = c.get("/soulseek/status").json()
        assert status["configured"] is False and status["connected"] is False
        assert status["computer"]
        response = c.post("/soulseek/jobs", json={"items": [{"title": "a", "subtitle": "b"}]})
        assert response.status_code == 503
        assert response.json()["detail"] == "Soulseek is not configured"


@pytest.mark.parametrize("favorited", [None, False, True])
def test_create_and_poll_job(client, favorited):
    c, manager, transport = client
    response = c.post(
        "/soulseek/jobs",
        json={
            "preferences": {"formatPriority": ["FLAC", "mp3"], "minMp3Bitrate": None, "autoDownload": False},
            "items": [{
                "title": "Pick Up",
                "subtitle": "DJ Koze",
                "sourceLabel": "Late Night Mix",
                **({"favorited": favorited} if favorited is not None else {}),
            }],
        },
    )
    assert response.status_code == 201, response.text
    job = response.json()
    assert job["items"][0]["status"] == "queued"
    assert job["items"][0]["sourceLabel"] == "Late Night Mix"

    # The TestClient runs the app on its own loop between requests; poll until
    # the worker has run.
    for _ in range(50):
        time.sleep(0.01)
        polled = c.get(f"/soulseek/jobs/{job['id']}").json()
        if polled["items"][0]["status"] == "review":
            break
    item = polled["items"][0]
    assert item["status"] == "review"
    assert item["candidates"][0]["username"] == "a"
    assert item["candidates"][0]["remotePath"] == GOOD
    assert item["candidates"][0]["extension"] == "flac"
    assert item["candidates"][0]["matchScore"] >= 85
    assert item["chosen"] is None

    chosen = c.post(
        f"/soulseek/jobs/{job['id']}/items/{item['id']}/choose",
        json={"username": "a", "remotePath": GOOD},
    )
    assert chosen.status_code == 200, chosen.text
    assert chosen.json()["status"] in ("matched", "downloading", "done")

    for _ in range(50):
        time.sleep(0.01)
        polled = c.get(f"/soulseek/jobs/{job['id']}").json()
        if polled["items"][0]["status"] == "done":
            break
    assert polled["items"][0]["status"] == "done"
    prefix = "[fav] " if favorited else ""
    path = Path(polled["items"][0]["localPath"])
    assert path.as_posix().endswith(f"Late Night Mix/{prefix}DJ Koze - Pick Up.flac")
    assert path.read_bytes() == b"audio"
    assert polled["items"][0]["candidates"] == []  # only sent while reviewing
    assert polled["items"][0]["jobId"] == job["id"]
    assert polled["items"][0]["maxAttempts"] == 3
    attempt = polled["items"][0]["attemptHistory"][0]
    assert attempt["peer"] == "a"
    assert attempt["remotePath"] == GOOD
    assert attempt["bytesReceived"] == attempt["totalBytes"]
    assert attempt["finishedAt"] is not None


def test_validation_errors(client):
    c, _, _ = client
    bad = c.post(
        "/soulseek/jobs",
        json={"preferences": {"formatPriority": ["wma"]}, "items": [{"title": "a", "subtitle": "b"}]},
    )
    assert bad.status_code == 422
    assert c.post("/soulseek/jobs", json={"items": []}).status_code == 422
    assert c.get("/soulseek/jobs/nope").status_code == 404
    assert c.post("/soulseek/jobs/nope/items/x/skip").status_code == 404


def test_skip_wrong_state_is_a_conflict(client):
    c, manager, _ = client
    job = c.post("/soulseek/jobs", json={"items": [{"title": "Pick Up", "subtitle": "DJ Koze"}]}).json()
    for _ in range(50):
        time.sleep(0.01)
        polled = c.get(f"/soulseek/jobs/{job['id']}").json()
        if polled["items"][0]["status"] == "done":
            break
    response = c.post(f"/soulseek/jobs/{job['id']}/items/{job['items'][0]['id']}/skip")
    assert response.status_code == 409


@pytest.fixture
def folder_client(tmp_path: Path, monkeypatch):
    from types import SimpleNamespace

    opened: list[Path] = []
    monkeypatch.setattr(api, "load_config", lambda: SimpleNamespace(download_dir=tmp_path))
    monkeypatch.setattr(api, "_reveal", opened.append)
    monkeypatch.setattr(api, "computer_name", lambda: "Studio Mac")
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as c:
        yield c, tmp_path, opened


def test_open_folder(folder_client):
    c, root, opened = folder_client
    (root / "Late Night Mix").mkdir()
    response = c.post("/soulseek/folders/open", json={"folder": "Late Night Mix"})
    assert response.status_code == 200, response.text
    assert response.json()["computer"] == "Studio Mac"
    assert opened == [(root / "Late Night Mix").resolve()]


def test_open_folder_missing_names_this_computer(folder_client):
    c, _, opened = folder_client
    response = c.post("/soulseek/folders/open", json={"folder": "Elsewhere"})
    assert response.status_code == 404
    assert "Studio Mac" in response.json()["detail"]
    assert opened == []


@pytest.mark.parametrize("folder", ["..", "../etc", "a/b", "/tmp", "."])
def test_open_folder_rejects_paths_outside_download_dir(folder_client, folder):
    c, root, opened = folder_client
    (root / "a" / "b").mkdir(parents=True)
    response = c.post("/soulseek/folders/open", json={"folder": folder})
    assert response.status_code == 400
    assert opened == []
