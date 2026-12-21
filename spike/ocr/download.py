#!/usr/bin/env python3
"""Download benchmark photos from Commons or verify direct downloads against the manifest digest.

Usage: python3 -I download.py MANIFEST OUT_DIR
Wikimedia throttles anonymous clients hard (HTTP 429): the script sleeps between files and honours Retry-After.
Commons downloads print author and licence. Other sources are listed in the corresponding manifest.
"""
import hashlib, json, os, sys, time, urllib.error, urllib.parse, urllib.request

UA = "gc-ocr-spike/0.1 (research; https://github.com/romlugas/games-collection)"

def get(url, tries=8):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=120).read()
        except urllib.error.HTTPError as e:
            wait = int(e.headers.get("Retry-After", "0") or 0)
            time.sleep(max(wait, 20 * (i + 1)))
        except Exception:
            time.sleep(10)
    return None

def main():
    manifest, out = sys.argv[1:3]
    os.makedirs(out, exist_ok=True)
    for p in json.load(open(manifest))["photos"]:
        dest = os.path.join(out, p["file"])
        if "url" in p and "sha256" in p:
            if os.path.exists(dest):
                with open(dest, "rb") as source:
                    data = source.read()
            else:
                data = get(p["url"], tries=2)
                time.sleep(2)
            if not data or hashlib.sha256(data).hexdigest() != p["sha256"]:
                raise ValueError(f"Missing or changed photo for {p['id']}, see {p['page']}")
            if not os.path.exists(dest):
                with open(dest, "xb") as target:
                    target.write(data)
            continue
        q = urllib.parse.urlencode(dict(action="query", format="json", titles=p["commons"], prop="imageinfo",
                                        iiprop="url|extmetadata", iiextmetadatafilter="LicenseShortName|Artist"))
        raw = get("https://commons.wikimedia.org/w/api.php?" + q)
        if raw is None: print("FAILED api", p["id"]); continue
        ii = list(json.loads(raw)["query"]["pages"].values())[0]["imageinfo"][0]
        meta = ii["extmetadata"]
        print(p["id"], "|", meta.get("LicenseShortName", {}).get("value"), "|", meta.get("Artist", {}).get("value", "")[:80])
        if not (os.path.exists(dest) and os.path.getsize(dest) > 0):
            data = get(ii["url"].split("?")[0])
            if data is None: print("FAILED download", p["id"]); continue
            open(dest, "wb").write(data)
            time.sleep(20)
        time.sleep(3)

if __name__ == "__main__": main()
