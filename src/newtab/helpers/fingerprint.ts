// Fingerprints of web pages, to see whether a watched page changed (no imports: also used by the background).
//
// Only the readable main text of the page counts (no scripts, styles, menus, headers, footers or sidebars).
// A page is stored as a fingerprint, never as text:
//  - hash: a short code of the whole text; any change of the text gives another code
//  - sig: 64 numbers ("MinHash" of the 5-word sequences of the text): comparing two of them estimates
//    how much of the text changed (about 1 KB per page, whatever the size of the page)

export interface PageFingerprint {
  hash: string
  sig: number[]
}

const SIGNATURE_SIZE = 64
const SHINGLE_WORDS = 5

const REMOVED_BLOCKS = ["script", "style", "noscript", "svg", "template", "iframe", "canvas", "head"]
const BOILERPLATE_BLOCKS = ["nav", "header", "footer", "aside", "form", "button", "select", "dialog"]
const BLOCK_TAGS = /<\/?(p|div|section|article|main|li|ul|ol|tr|td|th|table|h[1-6]|br|hr|blockquote|pre|dd|dt|dl|figure|figcaption)\b[^>]*>/gi

function removeBlocks(html: string, tags: string[]): string {
  let result = html
  for (const tag of tags) {
    result = result.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), " ")
  }
  return result
}

function innerOf(html: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)<\\/${tag}\\s*>`, "i").exec(html)
  return match ? match[1] : undefined
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => safeFromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => safeFromCodePoint(parseInt(n, 16)))
}

function safeFromCodePoint(code: number): string {
  try {
    return String.fromCodePoint(code)
  } catch (e) {
    return " "
  }
}

function toText(html: string): string {
  return decodeEntities(html.replace(BLOCK_TAGS, "\n").replace(/<[^>]*>/g, " "))
}

/** the readable main text of an HTML page, lowercase with single spaces */
export function extractMainText(html: string): string {
  let content = removeBlocks(html.replace(/<!--[\s\S]*?-->/g, " "), REMOVED_BLOCKS)
  // the main content of the page when it says where it is (and it has some text)
  for (const tag of ["main", "article"]) {
    const inner = innerOf(content, tag)
    if (inner !== undefined && toText(inner).trim().length >= 200) {
      content = inner
      break
    }
  }
  content = removeBlocks(content, BOILERPLATE_BLOCKS)
  return toText(content).toLowerCase().replace(/\s+/g, " ").trim()
}

/** FNV-1a, 32 bits */
function fnv1a(text: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

/** mixes a number into a well spread 32-bit number (murmur3 finalizer) */
function mix(value: number): number {
  let h = value >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

const SEEDS = Array.from({ length: SIGNATURE_SIZE }, (_v, i) => mix(0x9e3779b9 * (i + 1)))

export function fingerprintText(text: string): PageFingerprint {
  const hash = fnv1a(text).toString(16).padStart(8, "0") + fnv1a(text, 0x01234567).toString(16).padStart(8, "0")
  const words = text.split(" ").filter(Boolean)
  const shingles = new Set<number>()
  if (words.length <= SHINGLE_WORDS) {
    shingles.add(fnv1a(words.join(" ")))
  } else {
    for (let i = 0; i + SHINGLE_WORDS <= words.length; i++) {
      shingles.add(fnv1a(words.slice(i, i + SHINGLE_WORDS).join(" ")))
    }
  }
  const sig = SEEDS.map(() => 0xffffffff)
  shingles.forEach(shingle => {
    for (let i = 0; i < SIGNATURE_SIZE; i++) {
      const value = mix(shingle ^ SEEDS[i])
      if (value < sig[i]) {
        sig[i] = value
      }
    }
  })
  return { hash, sig }
}

export function fingerprintHtml(html: string): PageFingerprint {
  return fingerprintText(extractMainText(html))
}

/** estimated share of the text that changed between two fingerprints, 0..100 */
export function changedPercent(a: number[] | undefined, b: number[] | undefined): number {
  if (!a || !b || a.length !== b.length || a.length === 0) {
    return 100
  }
  const same = a.filter((v, i) => v === b[i]).length
  return Math.round((1 - same / a.length) * 100)
}
