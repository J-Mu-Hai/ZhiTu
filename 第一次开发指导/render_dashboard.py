"""Render the four development Markdown files as a self-contained local dashboard."""

import argparse
import re
from html import escape
from pathlib import Path
from urllib.parse import quote, urlsplit

FOLDER = Path(__file__).resolve().parent
OUTPUT = FOLDER / "开发看板.html"
DOCUMENTS = (
    ("tasks", "任务与进度", "tasks.md"),
    ("decisions", "决策记录", "decisions.md"),
    ("log", "开发日志", "development-log.md"),
    ("rules", "开发规则", "AGENTS.md"),
)
SECTIONS = {filename: section for section, _, filename in DOCUMENTS}
INLINE = re.compile(r"\x60([^\x60]+)\x60|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)")
HEADING = re.compile(r"^(#{1,6})\s+(.+)$")
LIST_ITEM = re.compile(r"^(\s*)([-*]|\d+\.)\s+(.+)$")
RECORD = re.compile(r"^((?:ZT|ADR)-\d+)\b")


def inline(value):
    def render_token(match):
        code, bold, label, target = match.groups()
        if code:
            return f"<code>{escape(code)}</code>"
        if bold:
            return f"<strong>{escape(bold)}</strong>"
        if target in SECTIONS:
            href = "#" + SECTIONS[target]
        elif urlsplit(target).scheme:
            if urlsplit(target).scheme not in {"http", "https"}:
                return escape(label)
            href = target
        elif target.startswith("//"):
            return escape(label)
        else:
            href = quote(target, safe="/#?=&%")
        return f'<a href="{escape(href, quote=True)}">{escape(label)}</a>'

    fragments = []
    cursor = 0
    for match in INLINE.finditer(value):
        fragments.extend((escape(value[cursor:match.start()]), render_token(match)))
        cursor = match.end()
    fragments.append(escape(value[cursor:]))
    return "".join(fragments)


def render_table(lines):
    header, _, *data = lines

    def row(line, element):
        cells = line.strip().strip("|").split("|")
        return "<tr>" + "".join(
            f"<{element}>{inline(cell.strip())}</{element}>" for cell in cells
        ) + "</tr>"

    return ('<div class="table-scroll"><table><thead>' + row(header, "th")
            + "</thead><tbody>" + "".join(row(line, "td") for line in data)
            + "</tbody></table></div>")


def render_list(lines, start):
    first = LIST_ITEM.match(lines[start])
    indent, marker, _ = first.groups()
    kind = "ul" if marker in {"-", "*"} else "ol"
    parts = [f"<{kind}>"]
    index = start
    while index < len(lines):
        match = LIST_ITEM.match(lines[index])
        if not match or len(match[1]) < len(indent):
            break
        current_kind = "ul" if match[2] in {"-", "*"} else "ol"
        if match[1] != indent or current_kind != kind:
            break
        parts.append("<li>" + inline(match[3]))
        index += 1
        while index < len(lines):
            child = LIST_ITEM.match(lines[index])
            if not child or len(child[1]) <= len(indent):
                break
            nested, index = render_list(lines, index)
            parts.append(nested)
        parts.append("</li>")
    parts.append(f"</{kind}>")
    return "".join(parts), index


def render_markdown(markdown, filename, record_ids):
    """Render the subset used by the management documents."""
    lines = markdown.splitlines()
    index = 0
    parts = []
    open_record = False
    while index < len(lines):
        line = lines[index]
        index += 1
        if not line.strip():
            continue
        heading = HEADING.match(line)
        if heading:
            level, title = len(heading[1]), heading[2]
            if level == 1:
                continue
            if open_record and level <= 3:
                parts.append("</article>")
                open_record = False
            record = RECORD.match(title) if level == 3 else None
            if record:
                record_id = record[1]
                if record_id in record_ids:
                    raise ValueError(f"{filename}: duplicate dashboard record ID {record_id}")
                record_ids.add(record_id)
                parts.append(f'<article id="{record_id}" class="record">')
                open_record = True
            parts.append(f"<h{level}>{inline(title)}</h{level}>")
        elif line.startswith("|") and index < len(lines) and re.match(r"^\|\s*:?-", lines[index]):
            start = index - 1
            while index < len(lines) and lines[index].startswith("|"):
                index += 1
            parts.append(render_table(lines[start:index]))
        elif LIST_ITEM.match(line):
            rendered, index = render_list(lines, index - 1)
            parts.append(rendered)
        elif line.startswith("\x60\x60\x60"):
            start = index
            while index < len(lines) and not lines[index].startswith("\x60\x60\x60"):
                index += 1
            parts.append("<pre><code>" + escape("\n".join(lines[start:index])) + "</code></pre>")
            index += 1
        else:
            parts.append(f"<p>{inline(line)}</p>")
    if open_record:
        parts.append("</article>")
    return "\n".join(parts)


HEAD = """<!doctype html>
<!-- Generated by render_dashboard.py from the management Markdown files. -->
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>知途 · 第一次开发看板</title>
<style>
:root {
  color-scheme: light;
  --ink: #172c29;
  --muted: #516762;
  --line: #d8e3dc;
  --accent: #176451;
  --paper: #fff;
  --surface: #f1f6f2;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  color: var(--ink);
  background: var(--surface);
  line-height: 1.65;
}
* { box-sizing: border-box; }
body { margin: 0; }
a { color: var(--accent); text-underline-offset: .22em; }
a:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
header { background: #193b34; color: #fff; }
.banner, .nav-inner, main { width: min(1140px, 100% - 40px); margin-inline: auto; }
.banner { padding-block: 32px 26px; display: flex; gap: 16px 32px; align-items: end; flex-wrap: wrap; }
.banner h1 { margin: 0; font-size: clamp(24px, 4vw, 34px); font-weight: 700; }
.banner .design { margin-left: auto; }
.banner a { color: #d9f5e6; }
nav { position: sticky; top: 0; z-index: 1; background: var(--paper); border-bottom: 1px solid var(--line); }
.nav-inner { position: relative; display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; padding-block: 12px; }
.nav-inner > a { font-weight: 600; }
.search { margin-left: auto; min-width: min(290px, 100%); }
.search input { width: 100%; padding: 8px 12px; border: 1px solid #a6bcb2; border-radius: 7px; font: inherit; }
#results { position: absolute; right: 0; top: 100%; width: min(100%, 440px); max-height: 45vh; overflow: auto; background: var(--paper); border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 8px 28px #17362b22; padding: 10px 16px; }
#results a { display: block; padding: 5px 0; }
main { padding-block: 26px; }
.document { margin-bottom: 24px; border: 1px solid var(--line); border-radius: 12px; background: var(--paper); padding: clamp(16px, 3vw, 32px); overflow-wrap: anywhere; }
.section-header { display: flex; align-items: baseline; gap: 8px 16px; justify-content: space-between; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
.section-header h2 { margin: 0; font-size: 24px; }
.section-header a { font-size: 14px; }
h2 { font-size: 19px; margin-top: 26px; }
h3 { font-size: 16px; margin: 20px 0 10px; }
p, ul, ol { margin: 8px 0 14px; }
li { margin: 4px 0; }
code { background: #eaf1eb; border-radius: 4px; padding: .1em .28em; color: #244f43; }
pre { overflow: auto; }
.table-scroll { overflow: auto; margin: 12px 0 18px; }
table { width: 100%; border-collapse: collapse; font-size: .94rem; }
th, td { padding: 9px 12px; border: 1px solid var(--line); text-align: left; vertical-align: top; }
th { background: #eaf1eb; }
td:first-child { min-width: 100px; }
.record { padding: 1px 16px 4px; margin-block: 12px; border-left: 3px solid #b5d3c5; background: #f8faf8; }
.document, .record { scroll-margin-top: 100px; }
.record:target { border-left-color: var(--accent); background: #edf7ef; }
@media (max-width: 640px) {
  .banner, .nav-inner, main { width: calc(100% - 24px); }
  .banner .design, .search { margin-left: 0; }
  .search { width: 100%; }
  .document, .record { scroll-margin-top: 132px; }
}
</style>
</head>
<body>
<header><div class="banner">
  <h1>知途 · 第一次开发看板</h1>
  <div class="design"><a href="zhitu_v0.1_development_complete.md">设计文档</a> · <a href="zhitu_ui_reference.html">交互原型</a></div>
</div></header>
"""

SEARCH = """
<script>
const input = document.querySelector('#lookup');
const results = document.querySelector('#results');
const records = Array.from(document.querySelectorAll('.record'), record => ({
  id: record.id,
  title: record.querySelector('h3').textContent,
  text: record.textContent.toLowerCase(),
}));
input.addEventListener('input', () => {
  const query = input.value.trim().toLowerCase();
  results.replaceChildren();
  results.hidden = !query;
  if (!query) return;
  const exact = records.find(record => record.id.toLowerCase() === query);
  const matches = exact ? [exact] : records.filter(record => record.text.includes(query));
  if (!matches.length) results.textContent = '未找到匹配的任务或决策。';
  for (const match of matches) {
    const link = document.createElement('a');
    link.href = '#' + match.id;
    link.textContent = match.title;
    results.append(link);
  }
});
results.addEventListener('click', event => {
  if (event.target.closest('a')) {
    results.hidden = true;
    input.value = '';
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') results.hidden = true;
});
</script>
</body></html>
"""


def dashboard():
    menu = "".join(f'<a href="#{section}">{label}</a>' for section, label, _ in DOCUMENTS)
    parts = [
        HEAD,
        '<nav aria-label="看板导航"><div class="nav-inner">' + menu,
        '<div class="search"><input type="search" id="lookup" aria-label="查找任务或决策" '
        'placeholder="查找任务或决策，如 ZT-001"></div><div id="results" hidden></div>',
        "</div></nav><main>",
    ]
    record_ids = set()
    for section, label, filename in DOCUMENTS:
        markdown = (FOLDER / filename).read_text(encoding="utf-8")
        parts.extend((
            f'<section id="{section}" class="document">',
            f'<div class="section-header"><h2>{label}</h2><a href="{filename}">查看 Markdown</a></div>',
            render_markdown(markdown, filename, record_ids),
            "</section>",
        ))
    return "\n".join((*parts, "</main>", SEARCH))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check that the dashboard is current")
    args = parser.parse_args()
    try:
        rendered = dashboard().encode("utf-8")
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_bytes() != rendered:
            parser.exit(1, "Dashboard is missing or stale. Run render_dashboard.py.\n")
        print("Dashboard is current.")
        return
    OUTPUT.write_bytes(rendered)
    print("Dashboard generated.")


if __name__ == "__main__":
    main()
