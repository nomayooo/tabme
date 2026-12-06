// no imports: also used by the background

/** the URL without protocol, "www.", hash and final "/", lowercase: equal for the same page */
export function normalizeUrlForComparison(url: string): string {
  try {
    const u = new URL(url)
    u.hash = ""
    let res = u.toString()
    if (res.endsWith("/")) {
      res = res.slice(0, -1)
    }
    return res.replace(/^https?:\/\/(www\.)?/, "").toLowerCase()
  } catch (e) {
    return url.trim().toLowerCase()
  }
}
