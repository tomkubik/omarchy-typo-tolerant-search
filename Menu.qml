import QtQuick
import "file:///usr/share/omarchy/shell/plugins/menu" as Upstream
import "file:///usr/share/omarchy/shell/plugins/menu/MenuModel.js" as UpstreamModel
import "TypoSearch.js" as TypoSearch

// Wraps the stock Omarchy menu instead of forking it, so updates to icons,
// guards, providers, themes, i18n, and keybindings flow through automatically.
//
// Exact searches run through UpstreamModel unchanged at zero extra cost. Only
// when a menu search returns zero rows does a second pass re-run forgiving
// typos (diacritic/Hangul folding, doubled-letter collapse, and
// Damerau-Levenshtein prefix matching).
Upstream.Menu {
  id: root

  property bool _typoPass: false
  property int _exactMatches: 0
  property bool _ranUpstreamTypoPass: false

  onFilterTextChanged: {
    root._exactMatches = 0
    root._ranUpstreamTypoPass = false
  }

  function matchesQuery(entry, query, typos) {
    var disabled = typeof root.isDisabled === "function" ? root.isDisabled(entry) : false
    var visible = root.isVisible(entry) && !disabled
    if (root._typoPass || typos === true) {
      if (typos === true) root._ranUpstreamTypoPass = true
      return TypoSearch.matchesQueryWithTypos(entry, query, visible)
    }
    var matched = UpstreamModel.matchesQuery(entry, query, visible)
    if (matched) root._exactMatches += 1
    return matched
  }

  function searchScore(entry, query, typos) {
    if (root._typoPass || typos === true)
      return TypoSearch.searchScore(root.items, entry, query, true)
    return UpstreamModel.searchScore(root.items, entry, query)
  }

  onLayoutSerialChanged: {
    var hadExactMatch = root._exactMatches > 0
    var ranUpstream = root._ranUpstreamTypoPass
    root._exactMatches = 0
    root._ranUpstreamTypoPass = false

    if (root._typoPass || ranUpstream || hadExactMatch) return
    if (root.dmenuActive || !root.rowsLoaded) return
    if (!root.filterText.trim()) return

    root._typoPass = true
    try {
      root.rebuildDisplay()
    } finally {
      root._typoPass = false
      root._exactMatches = 0
      root._ranUpstreamTypoPass = false
    }
  }
}
