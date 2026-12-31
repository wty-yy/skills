#!/usr/bin/env python3
"""Generate clickable light and dark compact skills tree SVGs from SKILL.md files.

Overview:
    Recursively scans the repository for directories containing ``SKILL.md``,
    groups them by relative category path, and writes GitHub-themed light and
    dark SVG diagrams under ``assets/`` with clickable links on every node.

Quick Start:
    python3 scripts/generate_skills_tree.py

Full Command:
    python3 scripts/generate_skills_tree.py --repo . --out-dir assets --repo-url https://github.com/wty-yy/skills/tree/master

Options:
    --repo: Repository root to scan for ``SKILL.md`` files.
    --out-dir: Output directory for ``skills-tree-light.svg`` and ``skills-tree-dark.svg``.
    --repo-url: Base GitHub tree URL used for clickable node links.

Notes:
    Uses only the Python standard library so diagrams can be regenerated after
    adding, renaming, or reorganizing skills without external dependencies.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from xml.sax.saxutils import escape

DEFAULT_REPO = Path(__file__).resolve().parent.parent
DEFAULT_REPO_URL = "https://github.com/wty-yy/skills/tree/master"
SANS = "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Noto Sans', Helvetica, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Noto Mono', 'DejaVu Sans Mono', monospace"

THEMES: dict[str, dict] = {
    "light": {
        "canvas_bg": "#ffffff",
        "canvas_border": "#d0d7de",
        "root_bg": "#24292f",
        "root_border": "#24292f",
        "root_fg": "#ffffff",
        "root_badge_bg": "#3b434d",
        "root_badge_fg": "#cbd5e1",
        "spine": "#cbd5e1",
        "chip_bg": "#f6f8fa",
        "chip_border": "#d8dee4",
        "chip_fg": "#24292f",
        "chip_hover_bg": "#eef6ff",
        "chip_hover_border": "#0969da",
        "chip_hover_fg": "#0969da",
        "direct_bg": "#f8fafc",
        "direct_border": "#d0d7de",
        "direct_fg": "#57606a",
        "categories": {
            "Coding":  {"fg": "#0969da", "bg": "#eef6ff", "border": "#9bc6ff", "line": "#80b5f8", "sub_bg": "#f4f9ff", "sub_fg": "#0550ae"},
            "Daily":   {"fg": "#b45309", "bg": "#fff7e6", "border": "#f4ca82", "line": "#e5b05c", "sub_bg": "#fffaf0", "sub_fg": "#92400e"},
            "Writing": {"fg": "#7c3aed", "bg": "#f5f0ff", "border": "#c9b3ff", "line": "#b394fa", "sub_bg": "#faf7ff", "sub_fg": "#6d28d9"},
            "Tools":   {"fg": "#157f3d", "bg": "#ecfdf3", "border": "#8adba8", "line": "#6cc98f", "sub_bg": "#f5fdf8", "sub_fg": "#14532d"},
        },
        "fallback": {"fg": "#0e7490", "bg": "#ecfeff", "border": "#a5f3fc", "line": "#67e8f9", "sub_bg": "#f2feff", "sub_fg": "#155e75"},
    },
    "dark": {
        "canvas_bg": "#0d1117",
        "canvas_border": "#30363d",
        "root_bg": "#21262d",
        "root_border": "#3d444d",
        "root_fg": "#f0f6fc",
        "root_badge_bg": "#30363d",
        "root_badge_fg": "#c9d1d9",
        "spine": "#3d444d",
        "chip_bg": "#161b22",
        "chip_border": "#30363d",
        "chip_fg": "#e6edf3",
        "chip_hover_bg": "#1c2d42",
        "chip_hover_border": "#58a6ff",
        "chip_hover_fg": "#79c0ff",
        "direct_bg": "#161b22",
        "direct_border": "#3d444d",
        "direct_fg": "#8b949e",
        "categories": {
            "Coding":  {"fg": "#58a6ff", "bg": "#12233b", "border": "#1f6feb", "line": "#388bfd", "sub_bg": "#101e33", "sub_fg": "#79c0ff"},
            "Daily":   {"fg": "#e3b341", "bg": "#2b2111", "border": "#9e6a03", "line": "#bb8009", "sub_bg": "#241c0e", "sub_fg": "#f2cc60"},
            "Writing": {"fg": "#bc8cff", "bg": "#241838", "border": "#8957e5", "line": "#a371f7", "sub_bg": "#1d142e", "sub_fg": "#d2a8ff"},
            "Tools":   {"fg": "#3fb950", "bg": "#12261e", "border": "#2ea043", "line": "#3fb950", "sub_bg": "#0f2019", "sub_fg": "#56d364"},
        },
        "fallback": {"fg": "#39c5cf", "bg": "#10272c", "border": "#1b7c83", "line": "#39c5cf", "sub_bg": "#0d2024", "sub_fg": "#56d4dd"},
    },
}


def discover_skill_tree(repo_root: Path) -> tuple[dict[str, dict], int]:
    """Discover skills by scanning non-hidden directories for ``SKILL.md``.

    Matches the repository installer layout where each skill lives under
    ``<category>/<skill>/SKILL.md`` or nested ``<category>/<sub>/<skill>/SKILL.md``.

    Args:
        repo_root: Repository root directory to scan.

    Returns:
        A tuple ``(tree, total_count)`` mapping top-level categories to their
        direct skills and subcategory mappings.
    """
    skill_dirs: list[Path] = []

    def walk(directory: Path) -> None:
        for entry in sorted(directory.iterdir(), key=lambda p: p.name):
            if entry.name.startswith(".") or not entry.is_dir() or entry.is_symlink():
                continue
            if (entry / "SKILL.md").is_file():
                skill_dirs.append(entry.relative_to(repo_root))
            else:
                walk(entry)

    walk(repo_root)

    tree: dict[str, dict] = {}
    for rel in sorted(skill_dirs, key=lambda p: p.as_posix()):
        parts = rel.parts
        if len(parts) == 1:
            top, name, sub = "Uncategorized", parts[0], None
        elif len(parts) == 2:
            top, name, sub = parts[0], parts[1], None
        else:
            top, name, sub = parts[0], parts[-1], "/".join(parts[1:-1])

        bucket = tree.setdefault(top, {"direct": [], "subs": {}})
        entry = (name, rel.as_posix())
        if sub is None:
            bucket["direct"].append(entry)
        else:
            bucket["subs"].setdefault(sub, []).append(entry)

    return tree, len(skill_dirs)


def _chip_width(label: str) -> int:
    """Compute a cross-platform monospace-safe pill width for a skill name."""
    return int(len(label) * 6.95 + 20)


def _pack_rows(
    items: list[tuple[str, str]],
    start_x: int,
    max_x: int,
    gap_x: int,
) -> list[list[tuple[str, str, int, int]]]:
    """Pack skill chips left-to-right into wrapped rows within ``max_x``."""
    rows: list[list[tuple[str, str, int, int]]] = []
    current: list[tuple[str, str, int, int]] = []
    x = start_x
    for name, rel in items:
        width = _chip_width(name)
        if current and x + width > max_x:
            rows.append(current)
            current = []
            x = start_x
        current.append((name, rel, x, width))
        x += width + gap_x
    if current:
        rows.append(current)
    return rows


def _link_open(url: str, css_class: str) -> str:
    """Build an SVG anchor opening tag with both SVG2 and XLink href attributes."""
    safe = escape(url)
    return f'<a href="{safe}" xlink:href="{safe}" target="_top" class="{css_class}">'


def _append_bracket(parts: list[str], x: float, y_top: float, height: float, color: str) -> None:
    """Append a subtle rounded bracket beside multi-row skill chip groups."""
    parts.append(
        f'<path d="M {x + 5:.1f},{y_top + 6:.1f} Q {x:.1f},{y_top + 6:.1f} {x:.1f},{y_top + 12:.1f} '
        f'L {x:.1f},{y_top + height - 12:.1f} Q {x:.1f},{y_top + height - 6:.1f} {x + 5:.1f},{y_top + height - 6:.1f}" '
        f'fill="none" stroke="{color}" stroke-width="1.35" opacity="0.75"/>'
    )


def _append_chips(
    parts: list[str],
    rows: list[list[tuple[str, str, int, int]]],
    y_top: float,
    block_h: float,
    chip_h: int,
    gap_y: int,
    repo_url: str,
    theme: dict,
    line_color: str,
    chips_start_x: int,
) -> None:
    """Render packed skill chips with clickable GitHub links."""
    total_rows_h = len(rows) * chip_h + (len(rows) - 1) * gap_y
    ry0 = y_top + (block_h - total_rows_h) / 2.0
    if len(rows) > 1:
        _append_bracket(parts, chips_start_x - 8, ry0, total_rows_h, line_color)

    for ri, row in enumerate(rows):
        ry = ry0 + ri * (chip_h + gap_y)
        for name, rel, cx, cw in row:
            parts.append(_link_open(f"{repo_url}/{rel}", "chip-link"))
            parts.append(
                f'  <rect x="{cx}" y="{ry:.1f}" width="{cw}" height="{chip_h}" rx="6" '
                f'fill="{theme["chip_bg"]}" stroke="{theme["chip_border"]}" stroke-width="1"/>'
            )
            parts.append(
                f'  <text x="{cx + cw / 2:.1f}" y="{ry + 16.3:.1f}" text-anchor="middle" '
                f'class="chip-text">{escape(name)}</text>'
            )
            parts.append("</a>")


def render_compact_tree_svg(
    tree: dict[str, dict],
    total: int,
    theme_name: str,
    repo_url: str,
) -> str:
    """Render a compact spine-and-chip directory tree as an SVG string.

    Places simple single-level categories first alphabetically and nested
    categories below so the main vertical spine stays short and balanced.

    Args:
        tree: Discovered category mapping from ``discover_skill_tree``.
        total: Total number of discovered skills.
        theme_name: Either ``"light"`` or ``"dark"``.
        repo_url: Base GitHub tree URL (e.g. ``https://github.com/user/repo/tree/master``).

    Returns:
        Complete SVG document text with clickable links on every node.
    """
    theme = THEMES[theme_name]
    repo_root_url = repo_url.split("/tree/")[0] if "/tree/" in repo_url else repo_url

    width = 980
    pad_x = 28
    pad_y = 26
    max_x = width - pad_x

    root_x, root_w, root_h = pad_x, 90, 34
    spine_x = root_x + 22

    cat_x, cat_w, cat_h = spine_x + 34, 104, 28
    chips_start_x = cat_x + cat_w + 30

    sub_x, sub_w, sub_h = cat_x + cat_w + 26, 112, 25
    sub_chips_start_x = sub_x + sub_w + 26

    chip_h, chip_gap_x, chip_gap_y = 25, 8, 7

    ordered_cats = sorted(tree.keys(), key=lambda c: (bool(tree[c]["subs"]), c.lower()))

    y = pad_y + root_h + 22
    blocks: list[dict] = []

    for cat in ordered_cats:
        data = tree[cat]
        if not data["subs"]:
            rows = _pack_rows(data["direct"], chips_start_x, max_x, chip_gap_x)
            block_h = max(len(rows) * chip_h + (len(rows) - 1) * chip_gap_y, cat_h)
            blocks.append({
                "type": "simple",
                "cat": cat,
                "count": len(data["direct"]),
                "y_top": y,
                "h": block_h,
                "cy": y + block_h / 2.0,
                "rows": rows,
            })
            y += block_h + 20
        else:
            sub_blocks: list[dict] = []
            ty = y
            entries: list[tuple[str, list[tuple[str, str]], bool]] = []
            if data["direct"]:
                entries.append(("direct", data["direct"], True))
            for sub_name in sorted(data["subs"].keys(), key=str.lower):
                entries.append((sub_name, data["subs"][sub_name], False))

            for label, items, is_direct in entries:
                rows = _pack_rows(items, sub_chips_start_x, max_x, chip_gap_x)
                bh = max(len(rows) * chip_h + (len(rows) - 1) * chip_gap_y, sub_h)
                sub_blocks.append({
                    "label": label,
                    "is_direct": is_direct,
                    "count": len(items),
                    "y_top": ty,
                    "h": bh,
                    "cy": ty + bh / 2.0,
                    "rows": rows,
                })
                ty += bh + 14

            total_h = (ty - 14) - y
            count = sum(sb["count"] for sb in sub_blocks)
            blocks.append({
                "type": "nested",
                "cat": cat,
                "count": count,
                "y_top": y,
                "h": total_h,
                "cy": sub_blocks[0]["cy"],
                "subs": sub_blocks,
            })
            y = ty + 6

    # Compute exact right and bottom edges for symmetric outer padding
    max_right = root_x + root_w
    for block in blocks:
        row_groups = [block["rows"]] if block["type"] == "simple" else [sb["rows"] for sb in block["subs"]]
        for rows in row_groups:
            for row in rows:
                for _, _, cx, cw in row:
                    max_right = max(max_right, cx + cw)
    width = int(max_right + pad_x)
    last_bottom = blocks[-1]["y_top"] + blocks[-1]["h"] if blocks else pad_y + root_h
    height = int(last_bottom + pad_y)

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'width="{width}" height="{height}" viewBox="0 0 {width} {height}" '
        f'role="img" aria-label="Skills directory tree ({total} skills)">',
        "<style>",
        f"  .root-title {{ font: 700 13.5px {SANS}; fill: {theme['root_fg']}; }}",
        f"  .root-badge {{ font: 600 10.5px {SANS}; fill: {theme['root_badge_fg']}; }}",
        f"  .cat-label {{ font: 600 12.5px {SANS}; }}",
        f"  .cat-count {{ font: 600 10.5px {SANS}; opacity: 0.8; }}",
        f"  .sub-label {{ font: 600 11.5px {SANS}; }}",
        f"  .sub-direct {{ font: 500 11.5px {SANS}; fill: {theme['direct_fg']}; font-style: italic; }}",
        f"  .chip-text {{ font: 450 11.3px {MONO}; fill: {theme['chip_fg']}; }}",
        "  a { text-decoration: none; cursor: pointer; }",
        "  .node-link:hover rect { opacity: 0.88; }",
        f"  .chip-link:hover rect {{ stroke: {theme['chip_hover_border']}; fill: {theme['chip_hover_bg']}; }}",
        f"  .chip-link:hover .chip-text {{ fill: {theme['chip_hover_fg']}; }}",
        "</style>",
        f'<rect x="0.5" y="0.5" width="{width - 1}" height="{height - 1}" rx="12" '
        f'fill="{theme["canvas_bg"]}" stroke="{theme["canvas_border"]}" stroke-width="1"/>',
    ]

    # Root pill
    root_y = pad_y
    parts.append(_link_open(repo_root_url, "node-link"))
    parts.append(
        f'  <rect x="{root_x}" y="{root_y}" width="{root_w}" height="{root_h}" rx="8" '
        f'fill="{theme["root_bg"]}" stroke="{theme["root_border"]}" stroke-width="1"/>'
    )
    parts.append(f'  <text x="{root_x + 15}" y="{root_y + 21.5}" class="root-title">skills</text>')
    parts.append(
        f'  <rect x="{root_x + root_w - 29}" y="{root_y + 8}" width="22" height="18" rx="9" '
        f'fill="{theme["root_badge_bg"]}"/>'
    )
    parts.append(
        f'  <text x="{root_x + root_w - 18}" y="{root_y + 20.5}" text-anchor="middle" '
        f'class="root-badge">{total}</text>'
    )
    parts.append("</a>")

    if blocks:
        parts.append(
            f'<path d="M {spine_x},{root_y + root_h} L {spine_x},{blocks[-1]["cy"] - 8:.1f}" '
            f'fill="none" stroke="{theme["spine"]}" stroke-width="1.8" stroke-linecap="round"/>'
        )

    for block in blocks:
        cat = block["cat"]
        pal = theme["categories"].get(cat, theme["fallback"])
        cy = block["cy"]

        # Main spine elbow to category
        parts.append(
            f'<path d="M {spine_x},{cy - 10:.1f} Q {spine_x},{cy:.1f} {spine_x + 10},{cy:.1f} L {cat_x},{cy:.1f}" '
            f'fill="none" stroke="{theme["spine"]}" stroke-width="1.8" stroke-linecap="round"/>'
        )

        # Category pill
        cat_url = repo_root_url if cat == "Uncategorized" else f"{repo_url}/{cat}"
        parts.append(_link_open(cat_url, "node-link"))
        parts.append(
            f'  <rect x="{cat_x}" y="{cy - cat_h / 2:.1f}" width="{cat_w}" height="{cat_h}" rx="7" '
            f'fill="{pal["bg"]}" stroke="{pal["border"]}" stroke-width="1.2"/>'
        )
        parts.append(
            f'  <text x="{cat_x + 12}" y="{cy + 4.3:.1f}" class="cat-label" fill="{pal["fg"]}">{escape(cat)}</text>'
        )
        parts.append(
            f'  <text x="{cat_x + cat_w - 11}" y="{cy + 3.8:.1f}" text-anchor="end" '
            f'class="cat-count" fill="{pal["fg"]}">{block["count"]}</text>'
        )
        parts.append("</a>")

        if block["type"] == "simple":
            parts.append(
                f'<line x1="{cat_x + cat_w}" y1="{cy:.1f}" x2="{chips_start_x - (8 if len(block["rows"]) > 1 else 0)}" '
                f'y2="{cy:.1f}" stroke="{pal["line"]}" stroke-width="1.5" stroke-dasharray="3,2.5"/>'
            )
            _append_chips(
                parts,
                block["rows"],
                block["y_top"],
                block["h"],
                chip_h,
                chip_gap_y,
                repo_url,
                theme,
                pal["line"],
                chips_start_x,
            )
        else:
            sub_spine_x = cat_x + cat_w + 13
            subs = block["subs"]
            parts.append(
                f'<line x1="{cat_x + cat_w}" y1="{cy:.1f}" x2="{sub_spine_x}" y2="{cy:.1f}" '
                f'stroke="{pal["line"]}" stroke-width="1.6"/>'
            )
            if len(subs) > 1:
                parts.append(
                    f'<line x1="{sub_spine_x}" y1="{subs[0]["cy"]:.1f}" x2="{sub_spine_x}" '
                    f'y2="{subs[-1]["cy"] - 7:.1f}" stroke="{pal["line"]}" stroke-width="1.6" stroke-linecap="round"/>'
                )
            for sb in subs:
                scy = sb["cy"]
                parts.append(
                    f'<path d="M {sub_spine_x},{max(subs[0]["cy"], scy - 8):.1f} '
                    f'Q {sub_spine_x},{scy:.1f} {sub_spine_x + 7},{scy:.1f} L {sub_x},{scy:.1f}" '
                    f'fill="none" stroke="{pal["line"]}" stroke-width="1.5"/>'
                )
                sub_url = f"{repo_url}/{cat}" if sb["is_direct"] else f"{repo_url}/{cat}/{sb['label']}"
                parts.append(_link_open(sub_url, "node-link"))
                if sb["is_direct"]:
                    parts.append(
                        f'  <rect x="{sub_x}" y="{scy - sub_h / 2:.1f}" width="{sub_w}" height="{sub_h}" rx="6" '
                        f'fill="{theme["direct_bg"]}" stroke="{theme["direct_border"]}" stroke-width="1" stroke-dasharray="3,2"/>'
                    )
                    parts.append(f'  <text x="{sub_x + 11}" y="{scy + 4.0:.1f}" class="sub-direct">direct</text>')
                    parts.append(
                        f'  <text x="{sub_x + sub_w - 10}" y="{scy + 3.8:.1f}" text-anchor="end" '
                        f'class="cat-count" fill="{theme["direct_fg"]}">{sb["count"]}</text>'
                    )
                else:
                    parts.append(
                        f'  <rect x="{sub_x}" y="{scy - sub_h / 2:.1f}" width="{sub_w}" height="{sub_h}" rx="6" '
                        f'fill="{pal["sub_bg"]}" stroke="{pal["border"]}" stroke-width="1.1"/>'
                    )
                    parts.append(
                        f'  <text x="{sub_x + 11}" y="{scy + 4.0:.1f}" class="sub-label" '
                        f'fill="{pal["sub_fg"]}">{escape(sb["label"])}</text>'
                    )
                    parts.append(
                        f'  <text x="{sub_x + sub_w - 10}" y="{scy + 3.8:.1f}" text-anchor="end" '
                        f'class="cat-count" fill="{pal["fg"]}">{sb["count"]}</text>'
                    )
                parts.append("</a>")

                line_end_x = sub_chips_start_x - (8 if len(sb["rows"]) > 1 else 0)
                parts.append(
                    f'<line x1="{sub_x + sub_w}" y1="{scy:.1f}" x2="{line_end_x}" y2="{scy:.1f}" '
                    f'stroke="{pal["line"]}" stroke-width="1.35" stroke-dasharray="3,2.5"/>'
                )
                _append_chips(
                    parts,
                    sb["rows"],
                    sb["y_top"],
                    sb["h"],
                    chip_h,
                    chip_gap_y,
                    repo_url,
                    theme,
                    pal["line"],
                    sub_chips_start_x,
                )

    parts.append("</svg>")
    return "\n".join(parts) + "\n"


def parse_args() -> argparse.Namespace:
    """Parse CLI arguments for SVG generation."""
    parser = argparse.ArgumentParser(description="Generate clickable compact skills tree SVGs.")
    parser.add_argument("--repo", type=Path, default=DEFAULT_REPO, help="Repository root to scan.")
    parser.add_argument("--out-dir", type=Path, default=None, help="Output directory (defaults to <repo>/assets).")
    parser.add_argument("--repo-url", default=DEFAULT_REPO_URL, help="Base GitHub tree URL for links.")
    return parser.parse_args()


def main() -> None:
    """Discover skills and write both light and dark compact tree SVGs."""
    args = parse_args()
    repo_root = args.repo.resolve()
    out_dir = (args.out_dir or (repo_root / "assets")).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    tree, total = discover_skill_tree(repo_root)
    for theme_name in ("light", "dark"):
        svg_text = render_compact_tree_svg(tree, total, theme_name, args.repo_url.rstrip("/"))
        output_path = out_dir / f"skills-tree-{theme_name}.svg"
        output_path.write_text(svg_text, encoding="utf-8")
        print(f"Wrote {output_path} ({total} skills)")


if __name__ == "__main__":
    main()
