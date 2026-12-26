"""Local speech recognition for the tests: the app in ./app asks here. Needs mlx_whisper and ollama."""
import email, http.server, json, subprocess, tempfile, threading, urllib.request
import mlx_whisper
LOCK = threading.Lock(); MODEL = "mlx-community/whisper-large-v3-turbo-q4"
class H(http.server.BaseHTTPRequestHandler):
    def out(s, x, code=200):
        o = json.dumps(x).encode(); s.send_response(code); s.send_header("Content-Type", "application/json"); s.send_header("Content-Length", str(len(o))); s.end_headers(); s.wfile.write(o)
    def ai(s, b):
        """Stands in for an AI service of either kind. The keys are only good here."""
        if s.headers.get("Authorization") != "Bearer test-key" and s.headers.get("x-api-key") != "test-key": return s.out({"error": {"message": "wrong key"}}, 401)
        if s.path.startswith("/v1/models"): return s.out({"data": [{"id": "ears"}, {"id": "pen"}]})
        if s.path == "/v1/audio/transcriptions":
            m = email.message_from_bytes(b"Content-Type: " + s.headers["Content-Type"].encode() + b"\r\n\r\n" + b)
            f = {p.get_param("name", header="content-disposition"): p.get_payload(decode=True) for p in m.get_payload()}
            with tempfile.NamedTemporaryFile(suffix=".webm") as w:
                w.write(f["file"]); w.flush()
                with LOCK: r = mlx_whisper.transcribe(w.name, path_or_hf_repo=MODEL, language=f.get("language", b"").decode() or None, temperature=0, sample_len=90, condition_on_previous_text=False)
            print("ears", r["text"][:90], flush=True); return s.out({"text": r["text"]})
        if s.path == "/v1/audio/speech":
            q = json.loads(b)
            if q["model"] == "mute": return s.out({"error": {"message": "no such voice"}}, 500)
            with tempfile.NamedTemporaryFile(suffix=".wav") as w:
                subprocess.run(["say", "-v", {"it": "Alice", "de": "Anna"}.get(q["model"][-2:], "Samantha"), "-o", w.name, "--file-format=WAVE", "--data-format=LEI16@22050", q["input"].replace("<", "").replace(">", ",")], check=True); o = open(w.name, "rb").read()
            print("tongue", q["model"], q["input"][:60], flush=True); s.send_response(200); s.send_header("Content-Type", "audio/wav"); s.send_header("Content-Length", str(len(o))); s.end_headers(); s.wfile.write(o); return
        q = json.loads(b); claude = s.path == "/v1/messages"
        task = q["system"] if claude else q["messages"][0]["content"]; text = q["messages"][-1]["content"]
        t = "<" + task.split(" to ")[1].split(".")[0] + "> " + text if task.startswith("Translate") else "- Summary by " + q["model"] if task.startswith("Summarise") else "Answer to: " + text.split("Question: ")[-1] + " | heard: " + str("Transcript:" in text and len(text.split("Transcript:")[1]) > 60)
        if task.startswith("You write the minutes"):
            who = text.split("People: ")[1].split("\n")[0].split(", ")
            t = "```json\n" + json.dumps({"topics": [{"title": "Garden", "points": [who[0] + " explained the plan for the new garden.", "Two trees are missing."], "result": "The garden will be planted."}, {"title": "", "points": []}], "decisions": ["The garden will be planted in March."], "tasks": [{"what": "Order two trees", "who": who[-1], "due": "2027-01-15"}, {"what": "Ask the neighbours", "who": "Grandma", "due": "soon"}], "open": ["Who pays for the trees?"], "next": "Next Tuesday at ten."}) + "\n```"
            print("minutes for", who, len(text), flush=True)
        if task.startswith("You are the memory"):
            import re
            old, now = text.split("Being said now:"); hit = next(((int(m[1]), m[2]) for m in re.finditer(r"^(\d+) \([\d-]+\): (.*)$", old, re.M) if "lantern" in m[2].lower() and "lantern" in now.lower()), None)
            t = json.dumps({"id": hit[0] if hit else 0, "how": ("against" if "blue" in now.lower() else "same") if hit else "none", "why": "Now the lanterns would be blue instead of gold." if hit else ""})
        if task.startswith("You draw a map"):
            import re
            said = text.split("Said:")[1]; at = lambda w: next((int(m[1]) for m in re.finditer(r"^\[(\d+)\] (.*)$", said, re.M) if w in m[2].lower()), 0)
            full = [("venue", "Harbour garden", "agreed", 4, "The party takes place in the harbour garden.", "garden", ["budget"]), ("budget", "Budget", "open", 3, "Three thousand euros are not enough for everything yet.", "budget", ["music"]), ("music", "Live band", "idea", 3, "A band would be nice, somebody has to ask.", "band", ["venue"]), ("weather", "Thunderstorm", "risk", 4, "If it rains there is no roof.", "rain", ["venue", "tents"]), ("tents", "Tents", "idea", 2, "Two big tents could be hired.", "tents", []), ("food", "Barbecue", "agreed", 3, "Everybody brings something for the grill.", "grill", ["budget"]), ("date", "20 June", "agreed", 5, "The date is fixed.", "june", ["venue"])]
            t = json.dumps({"places": [{"id": i, "name": n, "kind": k, "size": s, "note": o, "line": at(w), "roads": r} for i, n, k, s, o, w, r in full if at(w)] + [{"id": "", "name": "x"}, "junk", {"id": "far", "name": "<b>Far</b>", "kind": "nonsense", "line": 999999, "roads": ["nowhere", 3]}][:2]})
        if task.startswith("You are the black knight"):
            t = json.dumps({"blows": ["What happens if it rains? There is no roof at the harbour.", "Three thousand euros were not enough last year. Why should they be now?", "Nobody has asked the neighbours yet, and the music plays until midnight."]})
        if task.startswith("You are a mirror"):
            v = text.split("Versions:\n")[1].strip().split("\n"); day = {l[0]: ("friday" if "friday" in l.lower() else "monday" if "monday" in l.lower() else "") for l in v}
            fri, mon = [k for k, d in day.items() if d == "friday"], [k for k, d in day.items() if d == "monday"]
            t = json.dumps({"same": "The tents are ordered.", "cracks": [{"what": "The day", "versions": [{"who": fri, "says": "The tents are ordered by Friday."}, {"who": mon + ["Z", 7], "says": "The tents are ordered by Monday."}]}, {"what": "nothing", "versions": [{"who": ["A"], "says": "x"}]}, "junk"] if fri and mon else []})
            if "Garbled" in text: t = "hm, well"
            print("mirror", any(n in text for n in ("Anna:", "Marco:", "Sofia:")), flush=True)
        if task.startswith("You judge whether an answer"):
            ok = any(w in text.split("Answer:")[1].lower() for w in ("tent", "sponsor", "letter")); t = json.dumps({"holds": ok, "reply": "That takes the weight off." if ok else "That does not say who does it, or by when."})
            if "Garbled" in text.split("Answer:")[1]: t = "hm, well"
        if task.startswith("ME is"):
            t = "1. Yes, I bring the ladder.\n- \"Not this week, sorry.\"\nWhich ladder do you mean?"
            print("suggest", "ME:" in text, len(text), flush=True)
        if task.startswith("You judge how close"):
            said = text.split("Said:")[1].lower(); n = sum(w in said for w in ("date", "place", "budget"))
            t = json.dumps({"fill": round(n * 100 / 3), "left": "" if n > 2 else "The budget is still open." if n else "Date, place and budget are open."})
        print("pen", t[:90], flush=True)
        s.out({"stop_reason": "end_turn", "content": [{"type": "text", "text": t}]} if claude else {"choices": [{"message": {"content": t}}]})
    def do_GET(s):
        # A page somebody links to, with a picture.
        if s.path.split("?")[0] == "/page":
            o = f'<html><head><meta property="og:title" content="The long table in the garden"><meta property="og:description" content="Twelve seats, four lanterns &amp; a view of the lake."><meta property="og:image" content="http://{s.headers["Host"]}/pic.jpg"></head></html>'.encode(); k = "text/html"
        elif s.path == "/pic.jpg": o = open(__file__.replace("tests/speech/speech.py", "img/places/garden.jpg"), "rb").read(); k = "image/jpeg"
        else: return s.ai(b"")
        s.send_response(200); s.send_header("Content-Type", k); s.send_header("Content-Length", str(len(o))); s.end_headers(); s.wfile.write(o)
    def do_HEAD(s): s.send_response(200); s.send_header("Content-Type", "text/html"); s.send_header("Content-Length", "400"); s.end_headers()
    def do_POST(s):
        b = s.rfile.read(int(s.headers["Content-Length"]))
        if s.path.startswith("/v1/"): return s.ai(b)
        if s.path == "/speech":
            with tempfile.NamedTemporaryFile(suffix=".webm") as f:
                f.write(b); f.flush()
                with LOCK: t = mlx_whisper.transcribe(f.name, path_or_hf_repo=MODEL)["text"].strip()
        else:
            q = {"model": "bonsai-2:4b", "think": False, "stream": False, "keep_alive": 0, "options": {"num_ctx": 4096}, "prompt": "Summarise this meeting in at most 4 short bullet points. Only the bullet points.\n\n" + b.decode()}
            t = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:11434/api/generate", json.dumps(q).encode()), timeout=90))["response"]
        print(s.path, t[:90], flush=True)
        o = t.encode(); s.send_response(200); s.send_header("Content-Length", str(len(o))); s.end_headers(); s.wfile.write(o)
    def log_message(s, *a): pass
print("ready", flush=True)
http.server.ThreadingHTTPServer(("0.0.0.0", 8496), H).serve_forever()
