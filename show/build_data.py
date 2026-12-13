#!/usr/bin/env python3
"""Buduje dane dla trybu pokazu (show/index.html), żeby działał bez internetu:

  data/repo.js   – migawka repozytorium GitHub (wszystkie gałęzie origin/*: pliki, commity)
  data/vault.js  – migawka vaulta Obsidiana z folderu show/vault (bez notatek z HIDE)

Uruchom po `git fetch --all` i po podmianie vaulta:  python3 show/build_data.py
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
VAULT = os.path.join(HERE, "vault")
OUT = os.path.join(HERE, "data")

REPO_URL = "https://github.com/Pawel-Giza/Hackathon"
# Gałąź pokazywana na starcie (najnowszy system)
DEFAULT_BRANCH = "system-v2"
# Pliki większe niż to pokazujemy tylko z nazwy
MAX_FILE = 120_000
SKIP_FILE = re.compile(r"(^|/)(vendor/|node_modules/|__pycache__/)|\.(png|jpe?g|gif|ico|pdf|zip|db|sqlite)$", re.I)

# Notatki, których nie pokazujemy na ekranie (dossier osób, w tym jury)
HIDE = ["02 Osoby/"]
# Dane kontaktowe i hasła maskujemy w treści
REDACT = [
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"), "•••@•••"),
    (re.compile(r"(?<!\d)(\+48[ -]?)?\d{3}[ -]?\d{3}[ -]?\d{3}(?!\d)"), "••• ••• •••"),
    (re.compile(r"(password|hasło)(\s+)(\S+)", re.I), r"\1\2•••"),
]


def git(*args):
    return subprocess.run(["git", "-C", REPO, *args], capture_output=True, check=True).stdout


def build_repo():
    refs = git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin").decode().split()
    branches = [r.split("/", 1)[1] for r in refs if r != "origin/HEAD" and r != "origin"]
    blobs, out = {}, {"url": REPO_URL, "default": DEFAULT_BRANCH if DEFAULT_BRANCH in branches else "main", "branches": {}}
    for b in branches:
        ref = "origin/" + b
        files = []
        for line in git("ls-tree", "-r", "-l", ref).decode("utf-8").splitlines():
            meta, path = line.split("\t", 1)
            _, _, sha, size = meta.split()
            size = int(size) if size != "-" else 0
            entry = {"path": path, "size": size, "sha": sha}
            if not SKIP_FILE.search(path) and size <= MAX_FILE:
                if sha not in blobs:
                    raw = git("cat-file", "blob", sha)
                    try:
                        blobs[sha] = raw.decode("utf-8")
                    except UnicodeDecodeError:
                        blobs[sha] = None
            files.append(entry)
        log = git("log", "--format=%h%x1f%an%x1f%ad%x1f%s", "--date=format:%d.%m %H:%M", "-n", "40", ref).decode("utf-8")
        commits = [dict(zip(("sha", "author", "date", "msg"), l.split("\x1f"))) for l in log.splitlines()]
        count = int(git("rev-list", "--count", ref).decode().strip())
        out["branches"][b] = {"files": files, "commits": commits, "count": count}
    out["blobs"] = {k: v for k, v in blobs.items() if v is not None}
    return out


def build_vault():
    notes = []
    for root, dirs, files in os.walk(VAULT):
        dirs.sort()
        for f in sorted(files):
            if not f.endswith(".md"):
                continue
            rel = os.path.relpath(os.path.join(root, f), VAULT).replace(os.sep, "/")
            if any(rel.startswith(h) for h in HIDE):
                continue
            text = open(os.path.join(root, f), encoding="utf-8").read()
            for rx, rep in REDACT:
                text = rx.sub(rep, text)
            notes.append({"path": rel, "text": text})
    return {"name": "hackathon-krasnik", "notes": notes}


def write(name, var, data):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
        fh.write(f"window.{var} = ")
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")


if __name__ == "__main__":
    repo = build_repo()
    write("repo.js", "REPO", repo)
    print("repo:", ", ".join(f"{b} ({len(v['files'])} plików)" for b, v in repo["branches"].items()))
    if os.path.isdir(VAULT):
        vault = build_vault()
        write("vault.js", "VAULT", vault)
        print("vault:", len(vault["notes"]), "notatek (ukryte:", ", ".join(HIDE) + ")")
    else:
        print("brak folderu show/vault – pomijam vault", file=sys.stderr)
