"""Refresh the curated motion catalogue from the tournaments' public Tabbycat pages."""
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen


# Use stable IDs so saved rounds still refer to the same motions after a refresh.
tournaments = [
    ("DLSU Pre-UADC 2024", "https://dlsupreuadc2024.calicotab.com/dlsupreuadc2024/motions/"),
    ("Diliman Pre-UADC 2024", "https://dilimanpreuadc.calicotab.com/dpuadc2024/motions/"),
    ("UADC 2025", "https://edudrift.calicotab.com/uadc2025/motions/"),
    ("UADC 2026", "https://edudrift.calicotab.com/uadc2026/motions/"),
]
selections = [
    (0, "the AI race does more harm"),
    (2, "engineer endangered species"),
    (1, "premium placed on professionalism"),
    (0, "ban zero-hour contracts"),
    (1, "break up major mass media"),
    (3, "activists (e.g: Malala)"),
    (2, "subtle social conflicts"),
    (0, "ban margin trading"),
    (1, "pre nuptial agreements"),
]


class MotionPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.round = ""
        self.tag = ""
        self.motions = []

    def handle_starttag(self, tag, attrs):
        classes = dict(attrs).get("class", "").split()
        if tag == "h4" or (tag == "div" and "lead" in classes):
            self.tag = tag
            self.words = []

    def handle_data(self, data):
        if self.tag:
            self.words.extend(data.split())

    def handle_endtag(self, tag):
        if tag != self.tag:
            return
        text = " ".join(self.words)
        if tag == "h4":
            self.round = text
        elif text and self.round:
            self.motions.append((self.round, text))
        self.tag = ""


def fetch(url):
    parser = MotionPage()
    with urlopen(url, timeout=20) as page:
        parser.feed(page.read().decode("utf-8"))
    return parser.motions


def refresh():
    pages = [fetch(url) for name, url in tournaments]
    catalogue = []
    for source, phrase in selections:
        name, url = tournaments[source]
        matches = [(stage, text) for stage, text in pages[source]
                   if phrase in text and not stage.startswith("Novice")
                   and text.lower().startswith("th")]
        if len(matches) != 1:
            raise ValueError(f"Review {name} manually for {phrase!r}. Catalogue unchanged.")
        stage, original = matches[0]
        catalogue.append(dict(event=name, url=url, round=stage, original=original))
        print(name, stage, original)
    path = Path(__file__).parent / "app" / "archive.json"
    path.write_text(json.dumps(catalogue, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    refresh()
