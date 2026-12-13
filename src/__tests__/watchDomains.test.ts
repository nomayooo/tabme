import { findWatchDomain, getItemWatch, getWatchedPages, normalizeDomain } from "../newtab/helpers/watch"
import { IFolder, IFolderItem } from "../newtab/helpers/types"

const domains = [{ domain: "example.com", selector: ".price\ncount: .review" }, { domain: "shop.example.com", selector: ".stock" }]

function link(url: string, props: Partial<IFolderItem> = {}): IFolderItem {
  return { id: Math.random(), title: url, url, favIconUrl: "", ...props } as IFolderItem
}

const folder = { id: 1, title: "F", items: [] } as unknown as IFolder

test("normalizeDomain", () => {
  expect(normalizeDomain("https://www.Example.com/products/1")).toBe("example.com")
  expect(normalizeDomain(" shop.example.com:8080 ")).toBe("shop.example.com")
  expect(normalizeDomain("not a domain")).toBeUndefined()
  expect(normalizeDomain("example")).toBeUndefined()
})

test("findWatchDomain matches the domain and its subdomains, the most specific first", () => {
  expect(findWatchDomain("https://www.example.com/a", domains)?.domain).toBe("example.com")
  expect(findWatchDomain("https://example.com/a", domains)?.domain).toBe("example.com")
  expect(findWatchDomain("https://shop.example.com/a", domains)?.domain).toBe("shop.example.com")
  expect(findWatchDomain("https://notexample.com/a", domains)).toBeUndefined()
  expect(findWatchDomain("https://example.com.evil.org/a", domains)).toBeUndefined()
})

test("getItemWatch: own selectors, then the domain, then whole-page watches", () => {
  expect(getItemWatch(link("https://www.example.com/p"), folder, domains)).toEqual({ selector: ".price\ncount: .review", domain: "example.com" })
  expect(getItemWatch(link("https://www.example.com/p", { watch: true, watchSelector: ".own" }), folder, domains)).toEqual({ selector: ".own" })
  expect(getItemWatch(link("https://www.example.com/p", { watchDomainOff: true }), folder, domains)).toBeUndefined()
  expect(getItemWatch(link("https://www.example.com/p", { watchDomainOff: true }), { ...folder, watch: true }, domains)).toEqual({})
  expect(getItemWatch(link("https://other.org/p"), folder, domains)).toBeUndefined()
  expect(getItemWatch(link("https://other.org/p"), { ...folder, watch: true }, domains)).toEqual({})
})

test("getWatchedPages includes the links of watched domains", () => {
  const f = { ...folder, items: [link("https://example.com/a"), link("https://other.org/b"), link("https://shop.example.com/c", { archived: true })] }
  const pages = getWatchedPages([f], domains)
  expect(Array.from(pages.values())).toEqual([{ url: "https://example.com/a", selector: ".price\ncount: .review" }])
})
