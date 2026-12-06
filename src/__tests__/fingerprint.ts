import { changedPercent, extractMainText, fingerprintHtml, fingerprintText } from "../newtab/helpers/fingerprint"

const paragraph = (n: number) => `<p>Paragraph ${n} talks about pancakes, flour, eggs and milk for a nice breakfast at home.</p>`
const page = (body: string, extra = "") => `<html><head><title>T</title><style>.a{color:red}</style></head><body>
  <nav>Home About Contact</nav><header>Site header</header>${extra}
  <main>${body}</main>
  <footer>Copyright 2026</footer><script>var x = 1</script></body></html>`

const body = Array.from({ length: 40 }, (_v, i) => paragraph(i)).join("")

test("keeps only the main text", () => {
  const text = extractMainText(page(body))
  expect(text.startsWith("paragraph 0 talks about pancakes")).toBe(true)
  expect(text).not.toContain("home about contact")
  expect(text).not.toContain("copyright")
  expect(text).not.toContain("var x")
  expect(text).not.toContain("color:red")
})

test("decodes entities and ignores spacing and case", () => {
  expect(extractMainText("<body><p>Fish &amp;   Chips&nbsp;&#33;</p>\n<P>MORE</P></body>")).toBe("fish & chips ! more")
})

test("same text: same fingerprint, whatever changes outside of the main text", () => {
  const a = fingerprintHtml(page(body))
  const b = fingerprintHtml(page(body, "<aside>Ad of the day 123</aside>").replace("Copyright 2026", "Copyright 2027"))
  expect(b.hash).toBe(a.hash)
  expect(changedPercent(a.sig, b.sig)).toBe(0)
})

test("a changed text has another hash, and the share of the change is estimated", () => {
  const a = fingerprintHtml(page(body))
  const small = fingerprintHtml(page(body.replace("Paragraph 7 talks", "Paragraph 7 now talks")))
  expect(small.hash).not.toBe(a.hash)
  expect(changedPercent(a.sig, small.sig)).toBeLessThan(15)

  const rewritten = Array.from({ length: 40 }, (_v, i) => i < 20 ? paragraph(i) : `<p>Totally new text number ${i} about cars and roads.</p>`).join("")
  const big = fingerprintHtml(page(rewritten))
  expect(changedPercent(a.sig, big.sig)).toBeGreaterThan(30)
})

test("fingerprints are small", () => {
  const fp = fingerprintText("word ".repeat(50000).trim())
  expect(fp.sig.length).toBe(64)
  expect(JSON.stringify(fp).length).toBeLessThan(1000)
})
