import requests
from database.refresh_token import save_refresh_token
# "url for code : https://soundcloud.com/connect?client_id=47oKukeGQzwaH7SovD4M0ldNFYR12Vy8&response_type=code&redirect_uri=http://localhost:8080/callback&scope=non-expiring"

url = "https://api.soundcloud.com/oauth2/token"

data = {
    "grant_type": "authorization_code",
    "client_id": "47oKukeGQzwaH7SovD4M0ldNFYR12Vy8",
    "client_secret": "MpcZXDMnAN1nxETKAgkchCV91BOZnbZL",
    "redirect_uri": "http://localhost:8080/callback",
    "code": "eyJlbmMiOiJBMTI4Q0JDLUhTMjU2IiwiYWxnIjoiQTI1NktXIn0.sc_vmZFy8xocIhCpZwD2zzFG_-jB5Vy7f_SiULpaBhgNliRbbCmSfQ.myXlK1VE-v4ZEKixp9WKUw.dfSD4KwQly2hWgSKhszfy4MREDezukl-j1MXFzVw0NaSitzybQmGbGq5QDm0eBg77xN3fErIi_uXGm2bcJ_KBF2ULKugSWI3qcqZAMpcU-LZBlSUfjfR2mE6YUPZJbSgI2QZQ3dNFgYndUHNuIrKVn3Qhju2JJAfzWVZF7WXBRtPTRpS2krK_URMlTxQF8UK._Bs1ItBJvenUr-OW-nawxg"
}

res = requests.post(url, data=data)

print(res.status_code)

payload = res.json()

print(payload)

if "refresh_token" in payload:
    save_refresh_token(payload["refresh_token"])
    print("Refresh token saved")
else:
    print("OAuth failed")