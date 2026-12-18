#!/usr/bin/env python3
"""Build a safe, static-only Zenix AI public preview for Render Static Sites.

The build intentionally copies only public marketing pages and their public assets.
It never copies chatbot backend source, login/dashboard/admin pages, or data files.
"""
from __future__ import annotations

import os
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist-static"
BACKEND_BASE = os.environ.get(
    "ZENIX_BACKEND_URL", "https://test-complaints.onrender.com"
).rstrip("/")

PUBLIC_PAGES = [
    "about/index.html",
    "ai-chatbot/index.html",
    "business-growth/index.html",
    "chat-integration/index.html",
    "contact/index.html",
    "domain-email/index.html",
    "integrations/index.html",
    "payment-gateway/index.html",
    "pricing/index.html",
    "privacy/index.html",
    "products/index.html",
    "services/index.html",
    "solutions/index.html",
    "terms/index.html",
    "web-development/index.html",
]

PUBLIC_FILES = [
    "home-preview.html",
    "marketing.css",
    "navigation.css",
    "style.css",
    "script.js",
    "favicon.svg",
    "brand-logo.svg",
    "brand-mark.svg",
    "Zenix AI Glossy Orbit Logo.png",
    "Glossy Blue Zenix AI Orbital Logo (1)-Photoroom.png",
    "Logo 3.png",
]

def copy_file(relative_path: str) -> None:
    source = ROOT / relative_path
    if not source.is_file():
        raise FileNotFoundError(f"Required public asset is missing: {relative_path}")
    target = OUTPUT / relative_path
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)

def rewrite_backend_links(path: Path) -> None:
    html = path.read_text(encoding="utf-8")
    # Keep authentication and workflow tools on the existing FastAPI backend.
    html = re.sub(
        r'((?:href|src|action)\s*=\s*["\'])/(chatbot/[^"\']*)(["\'])',
        lambda match: (
            match.group(1) + BACKEND_BASE + "/" + match.group(2) + match.group(3)
        ),
        html,
        flags=re.IGNORECASE,
    )
    path.write_text(html, encoding="utf-8")

def main() -> None:
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)
    OUTPUT.mkdir(parents=True)

    for relative_path in PUBLIC_FILES:
        copy_file(relative_path)

    for relative_path in PUBLIC_PAGES:
        copy_file(relative_path)

    # Keep the existing home-preview.html as the single source of truth for the
    # static site's root page too; no duplicate hand-maintained homepage is made.
    shutil.copy2(OUTPUT / "home-preview.html", OUTPUT / "index.html")

    # Public legacy pages still reference this historical image URL. Serve the
    # supplied official glossy logo at that URL as a compatibility alias.
    official_logo = OUTPUT / "Zenix AI Glossy Orbit Logo.png"
    shutil.copy2(official_logo, OUTPUT / "glossy-blue-zenix-logo.png")

    # One older public service page still references style_4.css; use the
    # current shared public stylesheet rather than shipping a missing asset.
    shutil.copy2(OUTPUT / "style.css", OUTPUT / "style_4.css")

    # Public Images folder only. Never copy chatbot/, data/, or private runtime files.
    images_dir = ROOT / "Images"
    if images_dir.is_dir():
        for source in images_dir.rglob("*"):
            if source.is_file():
                target = OUTPUT / source.relative_to(ROOT)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)

    # Route all login/workflow paths back to the existing test backend.
    for html_file in OUTPUT.rglob("*.html"):
        rewrite_backend_links(html_file)

    required = [
        OUTPUT / "index.html",
        OUTPUT / "home-preview.html",
        OUTPUT / "marketing.css",
        OUTPUT / "Zenix AI Glossy Orbit Logo.png",
        OUTPUT / "ai-chatbot" / "index.html",
    ]
    missing = [str(path.relative_to(OUTPUT)) for path in required if not path.is_file()]
    if missing:
        raise RuntimeError("Static output is incomplete: " + ", ".join(missing))

    # Explicitly guard against publishing sensitive backend/data directories.
    forbidden = ["chatbot", "data", ".git"]
    leaked = [name for name in forbidden if (OUTPUT / name).exists()]
    if leaked:
        raise RuntimeError("Refusing to publish private directories: " + ", ".join(leaked))

    file_count = sum(1 for path in OUTPUT.rglob("*") if path.is_file())
    print(f"Zenix AI static preview built: {file_count} public files -> {OUTPUT}")

if __name__ == "__main__":
    main()
