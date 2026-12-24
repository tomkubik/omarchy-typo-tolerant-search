const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")

const pluginRoot = path.resolve(__dirname, "..")
const TypoSearch = require(path.join(pluginRoot, "TypoSearch.js"))

function makeItem(id, opts) {
  const parent = opts.parent !== undefined
    ? opts.parent
    : (id.includes(".") ? id.split(".").slice(0, -1).join(".") : "root")
  return {
    id,
    parent,
    kind: opts.kind || (opts.action ? "action" : "menu"),
    label: opts.label || id,
    description: opts.description || "",
    aliases: opts.aliases || [],
    searchTerms: opts.searchTerms || [],
    snapshotTitle: opts.snapshotTitle || "",
    important: opts.important === true,
    order: opts.order || 0
  }
}

const rawEntries = [
  makeItem("root", { parent: "", label: "Go", order: 0 }),
  makeItem("apps", { label: "Apps", order: 1 }),
  makeItem("appearance", { label: "Appearance", order: 2 }),
  makeItem("appearance.font", { label: "Font", action: "x", order: 3 }),
  makeItem("appearance.theme", { label: "Theme", description: "Change desktop look", action: "x", order: 4 }),
  makeItem("capture", { label: "Capture", order: 5 }),
  makeItem("capture.screenshot", { label: "Screenshot", action: "x", order: 6 }),
  makeItem("apps.files", { kind: "app", label: "Files", order: 7 }),
  makeItem("apps.foot", { kind: "app", label: "Foot", order: 8 }),
  makeItem("apps.firefox", { kind: "app", label: "Firefox", order: 9 })
]

const items = {}
const itemOrder = []
for (const entry of rawEntries) {
  items[entry.id] = entry
  itemOrder.push(entry.id)
}

// 1. Basic typo matching rules
assert.equal(TypoSearch.matchesQueryWithTypos(items["apps.files"], "ffiles", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(items["apps.files"], "ffil", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(items["appearance.font"], "fnot", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(items["appearance.font"], "fonnt", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(items["appearance.theme"], "thmee", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(items["appearance"], "apparence", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(items["capture.screenshot"], "scrnshot", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(items["appearance.font"], "abc", true), false)
assert.equal(TypoSearch.matchesQueryWithTypos(items["appearance.font"], "fnot", false), false)
assert.equal(TypoSearch.matchesQueryWithTypos(items["root"], "go", true), false)

// 2. Multilingual Unicode folding & CJK guard
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("sv.setup", { label: "Inställningar", action: "x" }), "installningar", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("vi.go", { label: "Đi", action: "x" }), "di", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("pl.look", { label: "Wygląd", action: "x" }), "wyglad", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("tr.light", { label: "Işık", action: "x" }), "isik", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("da.ok", { label: "Søge", action: "x" }), "soge", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("de.size", { label: "Größe", action: "x" }), "grosse", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("el.go", { label: "Μετάβαση", action: "x" }), "μεταβαση", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("ar.learn", { label: "تعلّم", action: "x" }), "تعلم", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("ko.learn", { label: "배우기", action: "x" }), "배어기", true), true)
assert.equal(TypoSearch.matchesQueryWithTypos(makeItem("zh.apps", { label: "应用", action: "x" }), "应答", true), false)

// 3. Ranking: doubled-letter beats general 1-edit, diacritic fold beats doubled-letter
const foldedItem = makeItem("sv.setup", { label: "Inställningar", action: "x", order: 10 })
assert.equal(TypoSearch.queryTypoScore(foldedItem, "installningar"), 35)
assert.equal(TypoSearch.queryTypoScore(items["apps.files"], "ffiles"), 45)
assert.equal(TypoSearch.queryTypoScore(items["appearance.font"], "fnot"), 70)
assert.equal(TypoSearch.queryTypoScore(items["capture.screenshot"], "scrnshot"), 80)

// 4. Prefilters skip DP on pasted long strings
const modelCtx = vm.createContext({})
vm.runInContext(fs.readFileSync(path.join(pluginRoot, "TypoSearch.js"), "utf8"), modelCtx)
const origPrefixDistances = modelCtx.prefixDistances
let dpCalls = 0
modelCtx.prefixDistances = (a, b) => (dpCalls += 1, origPrefixDistances(a, b))
for (const id of itemOrder) {
  modelCtx.matchesQueryWithTypos(items[id], "a".repeat(256), true)
}
assert.equal(dpCalls, 0, "prefilters must skip DP on pasted long strings")

// 5. Simulate Menu.qml subclass two-pass flow (extracting real functions from Menu.qml)
const menuQml = fs.readFileSync(path.join(pluginRoot, "Menu.qml"), "utf8")
const extractBlock = (pattern) => {
  const match = menuQml.match(pattern)
  assert.ok(match, `expected pattern ${pattern} in Menu.qml`)
  return match[1]
}

const matchesQueryBody = extractBlock(/\n  function matchesQuery\(entry, query, typos\) \{([\s\S]*?)\n  \}\n/)
const searchScoreBody = extractBlock(/\n  function searchScore\(entry, query, typos\) \{([\s\S]*?)\n  \}\n/)
const onLayoutSerialBody = extractBlock(/\n  onLayoutSerialChanged: \{([\s\S]*?)\n  \}\n/)

const evalMatchesQuery = new Function("root", "UpstreamModel", "TypoSearch", "entry", "query", "typos", matchesQueryBody)
const evalSearchScore = new Function("root", "UpstreamModel", "TypoSearch", "entry", "query", "typos", searchScoreBody)
const evalOnLayoutSerial = new Function("root", onLayoutSerialBody)

function simulateSearch(query, { dmenuActive = false, withIsDisabled = true, upstreamHasTypos = false } = {}) {
  let layoutSerial = 0
  let rebuildCalls = 0
  const displayed = []

  const root = {
    items,
    itemOrder,
    activeMenu: "root",
    filterText: query,
    rowsLoaded: true,
    dmenuActive,
    _typoPass: false,
    _exactMatches: 0,
    _ranUpstreamTypoPass: false,
    isVisible: () => true,
    matchesQuery(entry, q, typos) {
      return evalMatchesQuery(root, TypoSearch, TypoSearch, entry, q, typos)
    },
    searchScore(entry, q, typos) {
      return evalSearchScore(root, TypoSearch, TypoSearch, entry, q, typos)
    },
    rebuildDisplay(typos) {
      rebuildCalls += 1
      displayed.length = 0
      if (root.dmenuActive) {
        layoutSerial += 1
        evalOnLayoutSerial(root)
        return
      }
      const q = root.filterText.trim()
      if (q) {
        const rows = []
        for (const id of root.itemOrder) {
          const entry = root.items[id]
          if (!entry || entry.id === "root") continue
          const matched = upstreamHasTypos
            ? root.matchesQuery(entry, q, typos)
            : root.matchesQuery(entry, q)
          if (!matched) continue
          const score = upstreamHasTypos
            ? root.searchScore(entry, q, typos)
            : root.searchScore(entry, q)
          rows.push({ id: entry.id, score, label: entry.label })
        }
        if (upstreamHasTypos && !typos && rows.length === 0) {
          return root.rebuildDisplay(true)
        }
        rows.sort((a, b) => a.score - b.score || a.label.localeCompare(b.label))
        displayed.push(...rows)
      }
      layoutSerial += 1
      evalOnLayoutSerial(root)
    }
  }

  if (withIsDisabled) root.isDisabled = () => false

  root.rebuildDisplay()
  return { ids: displayed.map((r) => r.id), rebuildCalls, typoPassAfter: root._typoPass }
}

// Stock Omarchy 4.5 / 4.6+ (2-arg matchesQuery)
const ffiles = simulateSearch("ffiles")
assert.equal(ffiles.ids[0], "apps.files")
assert.equal(ffiles.rebuildCalls, 2)
assert.equal(ffiles.typoPassAfter, false)

const fnot = simulateSearch("fnot")
assert.ok(fnot.ids.includes("appearance.font"))
assert.equal(fnot.rebuildCalls, 2)

// Exact match must NEVER run second pass or include typo hits like Foot
const exactFont = simulateSearch("font")
assert.ok(exactFont.ids.includes("appearance.font"))
assert.ok(!exactFont.ids.includes("apps.foot"))
assert.equal(exactFont.rebuildCalls, 1)

// Unmatchable query runs at most 2 passes (no infinite recursion)
const nomatch = simulateSearch("zzzzzzzz")
assert.deepEqual(nomatch.ids, [])
assert.equal(nomatch.rebuildCalls, 2)
assert.equal(nomatch.typoPassAfter, false)

// Omarchy 4.0.x without root.isDisabled still works
const legacy = simulateSearch("ffiles", { withIsDisabled: false })
assert.equal(legacy.ids[0], "apps.files")

// dmenu mode never triggers typo fallback
const dmenu = simulateSearch("ffiles", { dmenuActive: true })
assert.equal(dmenu.rebuildCalls, 1)

// Future Omarchy with built-in 3-arg typo fallback avoids redundant 3rd pass
const futureUpstream = simulateSearch("ffiles", { upstreamHasTypos: true })
assert.equal(futureUpstream.ids[0], "apps.files")
assert.equal(futureUpstream.rebuildCalls, 2)

console.log("All typo-tolerant menu search tests passed.")
