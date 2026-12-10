import json
import os
from pathlib import Path

project = "StyleHelper"
author = "Notagai"
copyright = "2026, Notagai"
release = json.loads(
    (Path(__file__).resolve().parents[1] / "package.json").read_text(encoding="utf-8")
)["version"]
version = release
language = "en"
root_doc = "index"

extensions = ["sphinx_rtd_theme"]
html_theme = "sphinx_rtd_theme"
html_theme_options = {
    "collapse_navigation": False,
    "navigation_depth": 3,
    "sticky_navigation": True,
    "prev_next_buttons_location": "bottom",
}
html_context = {
    "display_github": True,
    "github_user": "Notagai",
    "github_repo": "debug-CSS-easily",
    "github_version": os.environ.get("DOCS_GITHUB_REF")
    or os.environ.get("READTHEDOCS_GIT_IDENTIFIER")
    or os.environ.get("GITHUB_HEAD_REF")
    or os.environ.get("GITHUB_REF_NAME")
    or "main",
    "conf_py_path": "/docs/",
}
html_title = f"StyleHelper {release} documentation"
exclude_patterns = ["_build"]
nitpicky = True
