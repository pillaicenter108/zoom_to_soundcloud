# app/config.py

import os
from dotenv import load_dotenv
from database.zoom_accounts import get_accounts
# Current file path = app/config.py
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Project root path
PROJECT_ROOT = os.path.dirname(BASE_DIR)

# Load .env from project root
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))


# SoundCloud
SC_CLIENT_ID = os.getenv("SC_CLIENT_ID")
SC_CLIENT_SECRET = os.getenv("SC_CLIENT_SECRET")

# Absolute Paths
DOWNLOAD_DIR = os.path.join(PROJECT_ROOT, "downloads")
