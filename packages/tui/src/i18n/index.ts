import { createSignal } from "solid-js"
import { content } from "./zh-CN.content"
import { messages } from "./zh-CN"

export const languages = ["en", "zh-CN"] as const

export type Language = (typeof languages)[number]

type Dictionary = Record<string, string>

const dictionaries: Record<Exclude<Language, "en">, Dictionary> = {
  "zh-CN": { ...content, ...messages },
}

export const [language, setLanguage] = createSignal<Language>("en")

export function t(text: string, params?: Record<string, string | number>): string {
  const current = language()
  const template = current === "en" ? text : (dictionaries[current][text] ?? text)
  if (!params) return template
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) =>
    params[key] === undefined ? match : String(params[key]),
  )
}

export function translate(current: Language, text: string): string {
  return current === "en" ? text : (dictionaries[current][text] ?? text)
}

const PARAM = /\{\{\s*(\w+)\s*\}\}/g
const HAN = /\p{Script=Han}/u
const WORD = /[A-Za-z0-9_]/
const TRANSLATABLE = /[A-Za-z0-9\p{Script=Han}]/u
const EMPTY: never[] = []
const isWord = (ch: string | undefined) => ch !== undefined && WORD.test(ch)
const isHan = (ch: string | undefined) => ch !== undefined && HAN.test(ch)

type Entry = {
  head: string
  params: string[]
  target: string
  literal: number
  inner?: RegExp
  whole: RegExp
}

type Index = {
  literals: Map<string, string>
  literalByFirst: Map<string, string[]>
  wholeByFirst: Map<string, Entry[]>
  innerByFirst: Map<string, Entry[]>
}

const indices = new Map<string, Index>()
const localized = new Map<string, string>()

function parseTemplate(text: string) {
  const chunks: string[] = []
  const params: string[] = []
  let last = 0
  for (const match of text.matchAll(PARAM)) {
    chunks.push(text.slice(last, match.index))
    params.push(match[1]!)
    last = match.index + match[0].length
  }
  chunks.push(text.slice(last))
  return { chunks, params }
}

function buildIndex(from: Language, to: Language): Index {
  const pairs: [string, string][] = []
  const entries = Object.entries(dictionaries[from === "en" ? (to as Exclude<Language, "en">) : from])
  if (to === "en") {
    const keys = new Map<string, string>()
    for (const [key, value] of entries) {
      const current = keys.get(value)
      if (current === undefined || key.length < current.length) keys.set(value, key)
    }
    for (const [value, key] of keys) pairs.push([value, key])
  } else {
    pairs.push(...entries)
  }
  const result: Index = {
    literals: new Map(),
    literalByFirst: new Map(),
    wholeByFirst: new Map(),
    innerByFirst: new Map(),
  }
  const add = <T>(map: Map<string, T[]>, key: string, value: T) => {
    const list = map.get(key)
    if (list) list.push(value)
    else map.set(key, [value])
  }
  for (const [source, target] of pairs) {
    const same = source === target
    const { chunks, params } = parseTemplate(source)
    if (params.length === 0) {
      result.literals.set(source, target)
      if (!same && TRANSLATABLE.test(source)) add(result.literalByFirst, source.slice(0, 2), source)
      continue
    }
    let body = ""
    for (const [position, chunk] of chunks.entries()) {
      body += chunk.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      if (position < params.length) body += "(.*?)"
    }
    const entry: Entry = {
      head: chunks[0]!,
      params,
      target,
      literal: chunks.join("").length,
      inner: chunks[0] && chunks.at(-1) ? new RegExp(body, "y") : undefined,
      whole: new RegExp(`^${body}$`),
    }
    add(result.wholeByFirst, entry.head.slice(0, 2), entry)
    if (entry.inner && !same) add(result.innerByFirst, entry.head.slice(0, 2), entry)
  }
  for (const list of result.literalByFirst.values()) list.sort((a, b) => b.length - a.length)
  return result
}

function getIndex(from: Language, to: Language): Index {
  const key = `${from}>${to}`
  let result = indices.get(key)
  if (!result) indices.set(key, (result = buildIndex(from, to)))
  return result
}

function candidates<T>(map: Map<string, T[]>, text: string, at: number): T[] {
  const two = map.get(text.slice(at, at + 2))
  const one = map.get(text[at]!)
  if (two) return one ? [...two, ...one] : two
  return one ?? EMPTY
}

function bounded(text: string, start: number, end: number): boolean {
  if (isWord(text[start]) && isWord(text[start - 1])) return false
  if (isWord(text[end - 1]) && isWord(text[end])) return false
  if (isHan(text[start]) && isHan(text[start - 1])) return false
  if (isHan(text[end - 1]) && isHan(text[end])) return false
  return true
}

function render(entry: Entry, match: RegExpExecArray, index: Index, depth: number): string {
  return entry.target.replace(PARAM, (_match, name: string) => {
    const value = match[entry.params.indexOf(name) + 1] ?? ""
    return depth > 0 && value.length > 0 ? convert(value, index, depth - 1) : value
  })
}

function convert(text: string, index: Index, depth: number): string {
  const literal = index.literals.get(text)
  if (literal !== undefined) return literal
  let best: { entry: Entry; match: RegExpExecArray } | undefined
  for (const entry of candidates(index.wholeByFirst, text, 0)) {
    if (!text.startsWith(entry.head)) continue
    const match = entry.whole.exec(text)
    if (match && (!best || entry.literal > best.entry.literal)) best = { entry, match }
  }
  if (best) return render(best.entry, best.match, index, depth)
  const parts = text.split(" · ")
  if (parts.length > 1) return parts.map((part) => convert(part, index, depth)).join(" · ")
  let out = ""
  let at = 0
  while (at < text.length) {
    let found: { text: string; length: number; literal: number } | undefined
    for (const entry of candidates(index.innerByFirst, text, at)) {
      if (!text.startsWith(entry.head, at)) continue
      entry.inner!.lastIndex = at
      const match = entry.inner!.exec(text)
      if (!match || !bounded(text, at, at + match[0].length)) continue
      if (!found || entry.literal > found.literal || (entry.literal === found.literal && match[0].length > found.length)) {
        found = { text: render(entry, match, index, depth), length: match[0].length, literal: entry.literal }
      }
    }
    for (const source of candidates(index.literalByFirst, text, at)) {
      if (source.length < (found?.literal ?? 0)) break
      if (text.startsWith(source, at) && bounded(text, at, at + source.length)) {
        found = { text: index.literals.get(source)!, length: source.length, literal: source.length }
        break
      }
    }
    if (found) {
      out += found.text
      at += found.length
    } else {
      out += text[at]
      at += text.codePointAt(at)! > 0xffff ? 2 : 1
    }
  }
  return out
}

export function localizeText(text: string, target: Language): string {
  const foreign = HAN.test(text)
  if (target === "en" ? !foreign : foreign) return text
  const index = getIndex(target === "en" ? "zh-CN" : "en", target)
  return text
    .split("\n")
    .map((line) => {
      const key = `${target}\n${line}`
      let result = localized.get(key)
      if (result === undefined) {
        if (localized.size > 5000) localized.clear()
        localized.set(key, (result = convert(line, index, 3)))
      }
      return result
    })
    .join("\n")
}
