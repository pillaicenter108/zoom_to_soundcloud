from database.firebase_config import db
from google.cloud.firestore_v1.base_query import FieldFilter
COLLECTION = "zoom_accounts"


def create_account(
    account_name,
    account_id,
    client_id,
    client_secret,
    host_email
):
    data = {
        
        "account_id": account_id,
        "client_id": client_id,
        "client_secret": client_secret,
        "host_email": host_email
    }

    db.collection("zoom_accounts").document(account_name).set(data)

    print("Account created successfully")



def update_account(account_name, data):
    db.collection("zoom_accounts").document(account_name).update(data)

    print("Account updated successfully")
def get_accounts():
    docs = db.collection(COLLECTION).stream()

    accounts = {}

    for doc in docs:
        data = doc.to_dict()

        accounts[doc.id] = data

    return accounts


def delete_account(account_data):
    db.collection(COLLECTION).document(account_data).delete()
    print("Successfully deleted")