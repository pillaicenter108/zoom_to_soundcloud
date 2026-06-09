import os
import firebase_admin

from firebase_admin import credentials, firestore

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

firebase_path = os.path.join(
    BASE_DIR,
    "secrets",
    "service_account.json"
)

cred = credentials.Certificate(firebase_path)

if not firebase_admin._apps:
    firebase_admin.initialize_app(cred)

db = firestore.client()