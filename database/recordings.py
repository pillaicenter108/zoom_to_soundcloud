from database.firebase_config import db
from google.cloud.firestore import ArrayUnion

RECORD_COLLECTION = "zoom_record_ids"


def save_record(record_id, meeting_name):

    db.collection(RECORD_COLLECTION).document("Record ids").set(
        {
            "records": ArrayUnion([
                {
                    "record_id": record_id,
                    "meeting_name": meeting_name
                }
            ])
        },
        merge=True
    )

    print("Record saved successfully")


def get_records():

    doc = (
        db.collection(RECORD_COLLECTION)
        .document("Record ids")
        .get()
    )

    if not doc.exists:
        return []

    data = doc.to_dict()

    return data.get("records", [])


def record_exists(record_id):

    records = get_records()

    for record in records:

        if record["record_id"] == record_id:
            return True

    return False