from database.firebase_config import db
from google.cloud.firestore_v1.base_query import FieldFilter

REFRESH_COLLECTION = "zoom_refresh_token"
def save_refresh_token(refresh_token):
    data = {
        "refresh_token": refresh_token
    }

    db.collection(REFRESH_COLLECTION).document("token").set(data)

    print("Refresh token saved successfully")


def get_refresh_token():
    doc = db.collection(REFRESH_COLLECTION).document("token").get()

    if doc.exists:
        return doc.to_dict().get("refresh_token")

    return None