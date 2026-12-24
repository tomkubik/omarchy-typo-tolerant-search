# Typo-Tolerant Menu Search

Frustrated when a single fat-fingered key like `ffiles` or `fnot` turns up an empty Omarchy menu? Install this plugin to add a zero-dependency typo-tolerant fallback right inside the stock Omarchy menu:

* forgives doubled keys, swapped letters, and missing accents across 50+ languages
* zero overhead on exact searches — only runs when exact search finds nothing
* wraps the stock Omarchy menu without forking so upstream updates keep working

![Typo-Tolerant Menu Search preview](preview.png)

## What it catches

| You type | Finds | How |
|---|---|---|
| `ffiles`, `ffil` | **Files** | Doubled-letter fast path (ranked above general 1-edit typos) |
| `fnot`, `fonnt`, `thmee` | **Font**, **Theme** | Damerau-Levenshtein prefix match (1 edit from 4+ codepoints; swapped pair = 1 edit) |
| `apparence`, `scrnshot` | **Appearance**, **Screenshot** | Up to 2 edits from 8+ codepoints |
| `installningar`, `wyglad`, `isik`, `di`, `μεταβαση`, `تعلم` | **Inställningar**, **Wygląd**, **Işık**, **Đi**, **Μετάβαση**, **تعلّم** | NFD diacritic folding + non-NFD Latin letter mapping (`ı`, `ł`, `đ`, `ø`, `ß`, `æ`, `œ`) |
| `배어기` | **배우기** | Hangul Jamo decomposition (single-jamo typo = 1 edit) |
| `font` | **Font** (never **Foot**) | Exact search succeeded, so typo fallback never runs |

Edit distance is skipped for CJK ideograph and kana terms to avoid short-word false positives, while folding and repeated-character collapse still apply.

## Installation

```bash
omarchy plugin add https://github.com/tomkubik/omarchy-typo-tolerant-search.git --enable
```

Or add first, inspect the code, and enable afterwards:

```bash
omarchy plugin add https://github.com/tomkubik/omarchy-typo-tolerant-search.git
omarchy plugin enable io.github.tomkubik.typo-tolerant-search
```

Enabling the plugin replaces `omarchy.menu` in place. Your existing shortcuts (`Super + Alt + Space`, `omarchy menu`, bar button, and `~/.config/omarchy/extensions/omarchy-menu.jsonc`) keep working unchanged.

## Usage

Open the Omarchy menu as usual and start typing. Exact searches behave identically to stock Omarchy; when an exact search returns zero results, the typo-tolerant fallback runs automatically. `omarchy-menu-select`, `omarchy-menu-input`, and keybinding search (`Super + K`) are left untouched.

## Updating

```bash
omarchy plugin update io.github.tomkubik.typo-tolerant-search
```

## Removal

```bash
omarchy plugin remove io.github.tomkubik.typo-tolerant-search
```

Removing (or disabling) the plugin automatically restores the built-in `omarchy.menu` and its bar button.

## Requirements and dependencies

- **Omarchy 4.5 / 4.6+ (Quattro)** with `omarchy-shell` (Quickshell).
- **Zero external dependencies** — uses only built-in QML/JavaScript inside `omarchy-shell` (never launches a second Quickshell process, runs no background daemon, and requires no elevated privileges).
- `Menu.qml` and `BarWidget.qml` import the packaged stock menu at `file:///usr/share/omarchy/shell/plugins/menu`. If your Omarchy installation lives at a custom `$OMARCHY_PATH`, update those `file://` import lines accordingly.

## How it works

Instead of forking Omarchy's menu, `Menu.qml` subclasses the built-in `Upstream.Menu` and `BarWidget.qml` reuses `Upstream.BarWidget`:

- Exact queries delegate straight to Omarchy's own `MenuModel.matchesQuery` and `MenuModel.searchScore`.
- When a non-empty menu query yields zero exact matches, `Menu.qml` runs a second pass using `TypoSearch.js`.
- Length and character-overlap prefilters skip dynamic programming on mismatched or long pasted strings so the shell stays responsive even on older CPUs.

## Security notice

Omarchy plugins run as unsandboxed code inside `omarchy-shell`. Review the three source files (`Menu.qml`, `BarWidget.qml`, and `TypoSearch.js`) before enabling.

## License

[MIT](LICENSE)
