# app/main.py

import uuid
import threading

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from fastapi.middleware.cors import CORSMiddleware

from app.services.sync_service import run_sync

from database.zoom_accounts import (
    create_account,
    update_account,
    delete_account,
    get_accounts
)

app = FastAPI()

# ─────────────────────────────────────────────
# CORS
# ─────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─────────────────────────────────────────────
# JOB STORE
# ─────────────────────────────────────────────

jobs: dict[str, dict] = {}


# ─────────────────────────────────────────────
# MODELS
# ─────────────────────────────────────────────

class SyncRequest(BaseModel):
    zoom_account: str
    from_date: str
    to_date: str


class ZoomAccountCreate(BaseModel):
    account_name: str
    account_id: str
    client_id: str
    client_secret: str
    host_email: str


class ZoomAccountUpdate(BaseModel):
    account_name: str
    data: dict


# ─────────────────────────────────────────────
# BACKGROUND JOB
# ─────────────────────────────────────────────

def _run_job(
    job_id: str,
    zoom_account: str,
    from_date: str,
    to_date: str
):

    job = jobs[job_id]

    job["status"] = "running"

    live_logs = job["logs"]

    try:

        result = run_sync(
            zoom_account,
            from_date,
            to_date,
            live_logs
        )

        job["status"] = result.get(
            "status",
            "success"
        )

        job["meetings_fetched"] = result.get(
            "meetings_fetched"
        )

        job["new_uploads"] = result.get(
            "new_uploads"
        )

    except Exception as exc:

        job["status"] = "error"

        job["error"] = str(exc)

        live_logs.append(
            f"❌ Unexpected error: {exc}"
        )


# ─────────────────────────────────────────────
# SYNC ENDPOINTS
# ─────────────────────────────────────────────

@app.post("/sync")
def sync(req: SyncRequest):

    job_id = str(uuid.uuid4())

    jobs[job_id] = {
        "status": "pending",
        "meetings_fetched": None,
        "new_uploads": None,
        "logs": [],
        "error": None,
    }

    thread = threading.Thread(
        target=_run_job,
        args=(
            job_id,
            req.zoom_account,
            req.from_date,
            req.to_date
        ),
        daemon=True,
    )

    thread.start()

    return {
        "job_id": job_id,
        "status": "pending"
    }


@app.get("/status/{job_id}")
def status(job_id: str):

    job = jobs.get(job_id)

    if job is None:

        raise HTTPException(
            status_code=404,
            detail="Job not found"
        )

    return {
        "job_id": job_id,
        **job
    }


# ─────────────────────────────────────────────
# ZOOM ACCOUNT ENDPOINTS
# ─────────────────────────────────────────────

@app.post("/zoom-account")
def add_zoom_account(req: ZoomAccountCreate):

    create_account(
        account_name=req.account_name,
        account_id=req.account_id,
        client_id=req.client_id,
        client_secret=req.client_secret,
        host_email=req.host_email
    )

    return {
        "status": "success",
        "message": "Zoom account created"
    }


@app.get("/zoom-accounts")
def show_zoom_accounts():

    accounts = get_accounts()

    return {
        "status": "success",
        "accounts": accounts
    }


@app.put("/zoom-account")
def edit_zoom_account(req: ZoomAccountUpdate):

    update_account(
        req.account_name,
        req.data
    )

    return {
        "status": "success",
        "message": "Zoom account updated"
    }


@app.delete("/zoom-account/{account_name}")
def remove_zoom_account(account_name: str):

    delete_account(account_name)

    return {
        "status": "success",
        "message": "Zoom account deleted"
    }