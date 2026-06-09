# app/soundcloud/auth.py

import requests

from app.config import SC_CLIENT_ID, SC_CLIENT_SECRET
from database.refresh_token import (
    get_refresh_token,
    save_refresh_token
)


def get_sc_token():

    refresh = get_refresh_token()

    if not refresh:
        print("No refresh token found in DB")
        return None

    url = "https://api.soundcloud.com/oauth2/token"

    data = {
        "client_id": SC_CLIENT_ID,
        "client_secret": SC_CLIENT_SECRET,
        "grant_type": "refresh_token",
        "refresh_token": refresh
    }

    res = requests.post(url, data=data)

    if res.status_code != 200:
        print("SoundCloud Auth Failed:", res.text)
        return None

    payload = res.json()

    # Save updated refresh token
    if "refresh_token" in payload:
        save_refresh_token(payload["refresh_token"])

    return payload["access_token"]