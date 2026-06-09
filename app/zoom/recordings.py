# app/zoom/recordings.py

import os
import re
import time
import requests

from app.config import DOWNLOAD_DIR


# ─────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────

def clean_name(name):

    name = re.sub(r'[\\/*?:"<>|]', "", name)

    return name.replace(" ", "_")


# ─────────────────────────────────────────────
# FETCH RECORDINGS
# ─────────────────────────────────────────────

def get_recordings(token, zoom, from_date, to_date):

    from datetime import datetime, timedelta

    headers = {
        "Authorization": f"Bearer {token}"
    }

    all_meetings = []
    seen_ids = set()

    start = datetime.strptime(from_date, "%Y-%m-%d")
    end = datetime.strptime(to_date, "%Y-%m-%d")

    current = start

    while current <= end:

        month_start = current

        if current.month == 12:

            next_month = current.replace(
                year=current.year + 1,
                month=1,
                day=1
            )

        else:

            next_month = current.replace(
                month=current.month + 1,
                day=1
            )

        month_end = next_month - timedelta(days=1)

        if month_end > end:
            month_end = end

        next_page_token = ""

        while True:

            url = (
                f"https://api.zoom.us/v2/users/"
                f"{zoom['host_email']}/recordings"
            )

            params = {
                "from": month_start.strftime("%Y-%m-%d"),
                "to": month_end.strftime("%Y-%m-%d"),
                "page_size": 300
            }

            if next_page_token:
                params["next_page_token"] = next_page_token

            print("Fetching recordings...")

            res = requests.get(
                url,
                headers=headers,
                params=params
            )

            print("Zoom Status:", res.status_code)

            if res.status_code != 200:
                print(res.text)
                break

            data = res.json()

            for meeting in data.get("meetings", []):

                mid = meeting.get("uuid") or meeting.get("id")

                if mid not in seen_ids:

                    seen_ids.add(mid)

                    all_meetings.append(meeting)

            next_page_token = data.get(
                "next_page_token",
                ""
            )

            if not next_page_token:
                break

        current = next_month

    return all_meetings


# ─────────────────────────────────────────────
# DOWNLOAD AUDIO
# ─────────────────────────────────────────────

def download_audio(token, meeting, file):

    os.makedirs(DOWNLOAD_DIR, exist_ok=True)

    topic = clean_name(
        meeting.get("topic", "meeting")
    )

    file_type = file.get(
        "file_type",
        "m4a"
    ).lower()

    filename = f"{topic}_{file['id']}.{file_type}"

    path = os.path.join(
        DOWNLOAD_DIR,
        filename
    )

    headers = {
        "Authorization": f"Bearer {token}"
    }

    for attempt in range(3):

        try:

            print(f"Downloading: {filename}")

            r = requests.get(
                file["download_url"],
                headers=headers,
                stream=True,
                timeout=60
            )

            if r.status_code == 200:

                with open(path, "wb") as f:

                    for chunk in r.iter_content(1024 * 1024):

                        if chunk:
                            f.write(chunk)

                print("Download completed")

                return path

            else:

                print("Download failed:", r.text)

        except Exception as e:

            print(f"Retry {attempt+1}/3 failed:", e)

            time.sleep(3)

    return None