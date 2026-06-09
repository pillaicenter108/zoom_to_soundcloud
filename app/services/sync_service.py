# app/services/sync_service.py



from app.zoom.auth import get_zoom_token

from app.zoom.recordings import (
    get_recordings,
    download_audio,
    clean_name
)

from database.recordings import (
    save_record,
    record_exists
)
from database.zoom_accounts import get_accounts

from app.soundcloud.auth import get_sc_token
from app.soundcloud.upload import upload_track

from app.services.cleanup_service import cleanup_downloads


def run_sync(choice, from_date, to_date, logs: list = None):

    # Shared live logs
    if logs is None:
        logs = []

    logs.append("🚀 Starting Zoom → SoundCloud Sync")

    # ─────────────────────────────────────────────
    # GET ZOOM ACCOUNT
    # ─────────────────────────────────────────────

    zoom_accounts = get_accounts()

    zoom = zoom_accounts.get(choice)

    if not zoom:

        logs.append("❌ Invalid Zoom account selected")

        return {
            "status": "error",
            "logs": logs,
            "meetings_fetched": 0,
            "new_uploads": 0
        }

    # ─────────────────────────────────────────────
    # ZOOM AUTH
    # ─────────────────────────────────────────────

    logs.append("🔐 Authenticating Zoom...")

    zoom_token = get_zoom_token(zoom)

    if not zoom_token:

        logs.append("❌ Zoom authentication failed")

        return {
            "status": "error",
            "logs": logs,
            "meetings_fetched": 0,
            "new_uploads": 0
        }

    logs.append("✅ Zoom authenticated")

    # ─────────────────────────────────────────────
    # SOUNDCLOUD AUTH
    # ─────────────────────────────────────────────

    logs.append("🔐 Authenticating SoundCloud...")

    sc_token = get_sc_token()

    if not sc_token:

        logs.append("❌ SoundCloud authentication failed")

        return {
            "status": "error",
            "logs": logs,
            "meetings_fetched": 0,
            "new_uploads": 0
        }

    logs.append("✅ SoundCloud authenticated")

    # ─────────────────────────────────────────────
    # FETCH RECORDINGS
    # ─────────────────────────────────────────────

    logs.append("📥 Fetching Zoom recordings...")

    meetings = get_recordings(
        zoom_token,
        zoom,
        from_date,
        to_date
    )

    logs.append(
        f"📥 Meetings fetched: {len(meetings)}"
    )

    new_count = 0
    recordings_fetched = 0

    # ─────────────────────────────────────────────
    # PROCESS RECORDINGS
    # ─────────────────────────────────────────────

    for meeting in meetings:

        topic = clean_name(
            meeting.get("topic", "meeting")
        )

        for file in meeting.get("recording_files", []):

            # Skip incomplete recordings
            if file.get("status") != "completed":
                continue

            # Only audio files
            if file.get("file_type", "").lower() not in [
                "m4a",
                "mp3"
            ]:
                continue

            recordings_fetched += 1

            rec_id = str(file["id"])

            # ─────────────────────────────────
            # CHECK DUPLICATES
            # ─────────────────────────────────

            if record_exists(rec_id):

                logs.append(
                    f"⏭ Already uploaded: {topic}"
                )

                continue

            # ─────────────────────────────────
            # DOWNLOAD AUDIO
            # ─────────────────────────────────

            logs.append(
                f"⬇️ Downloading: {topic}"
            )

            file_path = download_audio(
                zoom_token,
                meeting,
                file
            )

            if not file_path:

                logs.append(
                    f"❌ Download failed: {topic}"
                )

                continue

            logs.append(
                f"✅ Downloaded: {topic}"
            )

            # ─────────────────────────────────
            # UPLOAD TO SOUNDCLOUD
            # ─────────────────────────────────

            logs.append(
                f"🎧 Uploading: {topic}"
            )

            ok = upload_track(
                sc_token,
                file_path,
                topic
            )

            if ok:

                # Save to Firestore
                save_record(
                    rec_id,
                    topic
                )

                logs.append(
                    f"🎧 Uploaded: {topic}"
                )

                new_count += 1

            else:

                logs.append(
                    f"❌ Upload failed: {topic}"
                )

    # ─────────────────────────────────────────────
    # COMPLETE
    # ─────────────────────────────────────────────

    logs.append(
        f"✅ Sync completed | New uploads: {new_count}"
    )

    # Cleanup downloads folder in background
    import threading

    threading.Thread(
        target=cleanup_downloads,
        args=([],),
        daemon=True
    ).start()

    return {
        "status": "success",
        "logs": logs,
        "meetings_fetched": recordings_fetched,
        "new_uploads": new_count
    }