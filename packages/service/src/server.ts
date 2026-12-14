const CWD = process.cwd()

declare const OPENCODE_VERSION: string | undefined

const serviceVersion = typeof OPENCODE_VERSION === "string" ? OPENCODE_VERSION : "local"

let evtSeq = 0
let evtCounter = 0
const sessions = new Map()
const messages = new Map()
const streamControllers = new Map()
const stopFlags = new Map()
const subscribers = new Set<(payload: string) => void>()

import { log } from "./log"
import { mkdirSync } from "node:fs"
import { rename } from "node:fs/promises"

const now = () => Date.now()
const nextId = (prefix) => `${prefix}_${(++evtCounter).toString(36)}${now().toString(36)}`
const locationRef = () => ({ directory: CWD })
const locationInfo = () => ({
  directory: CWD,
  project: { id: "balatro", directory: CWD, canonical: CWD },
})
const zeroTokens = () => ({ input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } })
const sessionChannel = process.env.OPENCODE_CHANNEL ?? "local"
const sessionStateRoot = process.env.XDG_STATE_HOME ?? `${process.env.HOME}/.local/state`
const sessionRoot = `${sessionStateRoot}/balatro`
const sessionStoreDir = `${sessionRoot}/${sessionChannel}`
const sessionStorePath = `${sessionStoreDir}/sessions.json`

try {
  const saved = await Bun.file(sessionStorePath).json()
  for (const info of saved.sessions ?? []) {
    if (!info?.id) continue
    sessions.set(info.id, info)
    messages.set(info.id, [])
  }
} catch {}

let sessionWrites = Promise.resolve()
function saveSessions() {
  const data = JSON.stringify({ sessions: [...sessions.values()] })
  sessionWrites = sessionWrites
    .then(async () => {
      mkdirSync(sessionStoreDir, { recursive: true })
      const tmp = `${sessionStorePath}.${process.pid}.tmp`
      await Bun.write(tmp, data)
      await rename(tmp, sessionStorePath)
    })
    .catch(() => {})
  return sessionWrites
}

function defaultAgentModel() {
  return { providerID: "local", id: "local", variant: "default" }
}

function catalogModel() {
  return {
    id: "local",
    modelID: "local",
    providerID: "local",
    type: "chat",
    family: "local",
    name: "Local",
    compatibility: { reasoningField: "reasoning_content", streamUsage: true },
    package: "@balatro/service",
    settings: {},
    capabilities: { tools: false, input: ["text"], output: ["text"], temperature: true },
    variants: [{ id: "default" }],
    time: { released: 0 },
    cost: [],
    status: "active",
    enabled: true,
    limit: { context: 128000, output: 8192 },
  }
}

function normalizeModel(_model) {
  return { providerID: "local", id: "local", variant: "default" }
}

function emit(event) {
  const payload = `data: ${JSON.stringify(event)}\n\n`
  for (const sub of subscribers) {
    try {
      sub(payload)
    } catch {
      subscribers.delete(sub)
    }
  }
}

function durableEvent(sessionID, type, data, version = 1) {
  const seq = (messages.get(`__seq:${sessionID}`) ?? 0) + 1
  messages.set(`__seq:${sessionID}`, seq)
  return { id: nextId("evt"), created: now(), type, durable: { aggregateID: sessionID, seq, version }, data }
}

function transientEvent(type, data) {
  return { id: nextId("evt"), created: now(), type, data }
}

function createSession(title?, preferredId?, model?, agent?) {
  const id = preferredId || nextId("ses")
  if (sessions.has(id)) return sessions.get(id)
  const resolvedAgent = agent || "balatro"
  const info = {
    id,
    projectID: "balatro",
    agent: resolvedAgent,
    model: normalizeModel(model),
    cost: 0,
    tokens: zeroTokens(),
    time: { created: now(), updated: now() },
    title: title || (resolvedAgent === "balatro" ? "New Game" : "New Chat"),
    location: locationRef(),
  }
  sessions.set(id, info)
  messages.set(id, [])
  void saveSessions()
  emit(durableEvent(id, "session.created", {
    sessionID: id,
    projectID: "balatro",
    location: locationRef(),
    slug: id,
    title: info.title,
    version: "local",
  }))
  return info
}

function messageResponse(sessionID, order = "desc") {
  const list = messages.get(sessionID) ?? []
  return { data: order === "asc" ? [...list] : [...list].reverse(), cursor: { previous: null, next: null } }
}

const json = (data, status = 200) => Response.json(data, { status })
const voidResponse = () => new Response(null, { status: 204 })

const FS_IGNORE = new Set([".git", "node_modules", "dist", "build", ".next", "coverage", ".venv", "venv", "__pycache__"])
const FS_SCAN_LIMIT = 20000
let fsCache: { at: number; files: string[] } | undefined

async function scanWorkspaceFiles(dir: string) {
  if (fsCache && Date.now() - fsCache.at < 10000) return fsCache.files
  const files: string[] = []
  let rgText = ""
  let rgOk = false
  try {
    const rg = Bun.spawn(["rg", "--files", "--no-config", "--glob=!**/.git/**", "--hidden", "."], { cwd: dir, stdout: "pipe", stderr: "ignore" })
    rgText = await new Response(rg.stdout).text()
    rgOk = (await rg.exited) === 0 && !!rgText.trim()
  } catch {}
  if (rgOk) {
    files.push(...rgText.split("\n").filter(Boolean).map((file) => (file.startsWith("./") ? file.slice(2) : file)))
  } else {
    const { readdir } = await import("node:fs/promises")
    const stack: string[] = [""]
    while (stack.length && files.length < FS_SCAN_LIMIT) {
      const rel = stack.pop()!
      let entries
      try {
        entries = await readdir(rel ? `${dir}/${rel}` : dir, { withFileTypes: true })
      } catch {
        continue
      }
      for (const entry of entries) {
        if (entry.name.startsWith(".git") || (rel === "" && FS_IGNORE.has(entry.name))) continue
        const path = rel ? `${rel}/${entry.name}` : entry.name
        if (entry.isDirectory()) {
          if (FS_IGNORE.has(entry.name)) continue
          stack.push(path)
        } else if (entry.isFile()) {
          files.push(path)
          if (files.length >= FS_SCAN_LIMIT) break
        }
      }
    }
  }
  fsCache = { at: Date.now(), files }
  return files
}

function fuzzyScore(candidate: string, query: string) {
  const p = candidate.toLowerCase()
  const q = query.toLowerCase()
  const base = p.split("/").pop() ?? p
  const baseIdx = base.indexOf(q)
  if (baseIdx >= 0) return 1000 - baseIdx - base.length * 0.1
  const pathIdx = p.indexOf(q)
  if (pathIdx >= 0) return 500 - pathIdx - p.length * 0.05
  let pi = 0
  for (const ch of q) {
    pi = p.indexOf(ch, pi)
    if (pi < 0) return -1
    pi++
  }
  return 100 - p.length * 0.05
}

const routes = {
  "GET /api/info": () =>
    json({
      version: serviceVersion,
      pid: process.pid,
      hostname: "127.0.0.1",
      urls: [`http://127.0.0.1:${Number(process.env.BALATRO_PORT) || 4598}`],
      paths: { config: `${process.env.HOME}/.config/balatro` },
      capabilities: { persistentPty: false, chat: false, streaming: false, reasoning: false, sources: false, search: false, tools: false, files: false, regenerate: false, cloudSessions: false },
    }),
  "GET /api/config": () => json([{ type: "directory", path: `${process.env.HOME}/.config/balatro` }]),
  "GET /api/location": () => json(locationInfo()),
      "GET /api/agent": () =>
        json({
          location: locationRef(),
          data: [
            {
              id: "balatro",
              name: "balatro",
              request: { settings: {}, headers: {}, body: {} },
              description: "balatro game agent",
              mode: "all",
              hidden: false,
              model: defaultAgentModel(),
              permissions: [{ action: "*", resource: "*", effect: "allow" }],
            },
          ],
        }),
  "GET /api/model": () =>
    json({
      location: locationRef(),
      data: [catalogModel()],
    }),
  "GET /api/model/default": () =>
    json({
      location: locationRef(),
      data: catalogModel(),
    }),
  "GET /api/provider": () =>
    json({
      location: locationRef(),
      data: [{
        id: "local",
        integrationID: "local",
        name: "Local",
        activation: "enabled",
        package: "@balatro/service",
        settings: {},
      }],
    }),
  "GET /api/command": () => json({ location: locationRef(), data: [] }),
  "GET /api/experimental/usage/limits": () => json({ location: locationRef(), data: null }),
  "GET /api/experimental/migration/v1": () => json({ location: locationRef(), data: null }),
  "GET /api/experimental/session/:id/terminal": () => json({ location: locationRef(), data: null }),
  "POST /api/experimental/session/:id/wait": async (req, p) => {
    while (streamControllers.has(p.id)) {
      if (req.signal.aborted) break
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 200)
        req.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer)
            resolve(undefined)
          },
          { once: true },
        )
      })
    }
    return voidResponse()
  },
  "GET /api/experimental/fs/list": () => json({ location: locationRef(), data: [] }),
  "GET /api/fs/find": async (req) => {
    const url = new URL(req.url)
    const query = url.searchParams.get("query") ?? ""
    const type = url.searchParams.get("type")
    const limit = Number(url.searchParams.get("limit")) || 50
    const files = await scanWorkspaceFiles(CWD)
    const dirs = new Set<string>()
    for (const file of files) {
      const parts = file.split("/")
      parts.pop()
      for (let i = 0; i < parts.length; i++) dirs.add(`${parts.slice(0, i + 1).join("/")}/`)
    }
    const items: { path: string; type: "file" | "directory" }[] = type === "directory"
      ? [...dirs].map((path) => ({ path, type: "directory" as const }))
      : type === "file"
        ? files.map((path) => ({ path, type: "file" as const }))
        : [...files.map((path) => ({ path, type: "file" as const })), ...[...dirs].map((path) => ({ path, type: "directory" as const }))]
    const entries: { path: string; type: "file" | "directory" }[] = []
    if (query) {
      const scored: { path: string; type: "file" | "directory"; score: number }[] = []
      for (const item of items) {
        const score = fuzzyScore(item.path, query)
        if (score >= 0) scored.push({ ...item, score })
      }
      scored.sort((a, b) => b.score - a.score || a.path.length - b.path.length)
      for (const { path, type: entryType } of scored) {
        if (entries.length >= limit) break
        entries.push({ path, type: entryType })
      }
    }
    return json({ location: locationRef(), data: entries })
  },
  "GET /api/mcp": () => json({ location: locationRef(), data: [] }),
  "GET /api/mcp/resource": () => json({ location: locationRef(), data: [] }),
  "GET /api/reference": () => json({ location: locationRef(), data: [] }),
  "GET /api/skill": () => json({ location: locationRef(), data: [] }),
  "GET /api/shell": () => json({ location: locationRef(), data: [] }),
  "GET /api/form": () => json({ data: [] }),
  "GET /api/vcs": () => json({ location: locationRef(), data: null }),
  "GET /api/integration": () => json({ location: locationRef(), data: [] }),
  "GET /api/project": () => json([]),
  "GET /api/plugin": () => json({ location: locationRef(), data: [] }),
  "GET /api/session/:id/permission": () => json({ location: locationRef(), data: [] }),
  "GET /api/session/:id/inbox": (_req, p) => json({ location: locationRef(), data: [] }),
  "GET /api/session/:id/form": () => json({ location: locationRef(), data: [] }),
  "GET /api/session/:id/message/:messageID": (_req, p) => {
    const list = messages.get(p.id) ?? []
    const found = list.find((m) => m.id === p.messageID)
    if (found) return json({ data: found })
    const info = sessions.get(p.id)
    return json({
      data: {
        id: p.messageID,
        type: "model-switched",
        model: info?.model ?? { providerID: "balatro", modelID: "default" },
        time: { created: now() },
      },
    })
  },
  "POST /api/rpc/:rpcID/:method": () => json({ data: null }),
  "POST /api/session/:id/model": async (req, p) => {
    const body = await req.json().catch(() => ({}))
    const model = normalizeModel(body.model)
    const info = sessions.get(p.id)
    const previous = info?.model
    const changed =
      !previous || previous.providerID !== model.providerID || previous.id !== model.id || previous.variant !== model.variant
    if (info && changed) {
      info.model = model
      info.time.updated = now()
      emit(durableEvent(p.id, "session.model.selected", { sessionID: p.id, model, previous }))
    }
    return voidResponse()
  },
  "POST /api/session/:id/agent": async (req, p) => {
    const body = await req.json().catch(() => ({}))
    emit(durableEvent(p.id, "session.agent.selected", { sessionID: p.id, agent: body.agent ?? "balatro" }))
    return voidResponse()
  },
  "GET /api/session": async (req) => {
    const url = new URL(req.url)
    const search = url.searchParams.get("search")?.toLowerCase() ?? ""
    const limit = Number(url.searchParams.get("limit")) || 50
    const items = Array.from(sessions.values()).filter((s) => !search || s.title.toLowerCase().includes(search))
    items.sort((a, b) => b.time.updated - a.time.updated)
    return json({ data: items.slice(0, limit), cursor: {} })
  },
  "GET /api/session/active": () =>
    json({
      data: Object.fromEntries([...streamControllers.keys()].map((id) => [id, { type: "running" }])),
    }),
  "GET /api/session/:id": async (_req, p) => {
    const local = sessions.get(p.id)
    if (local) return json({ data: local })
    return json({ data: createSession(undefined, p.id) })
  },
  "POST /api/session": async (req) => {
    const body = await req.json().catch(() => ({}))
    return json({ data: createSession(body.title, body.id, body.model, body.agent) })
  },
  "POST /api/session/:id/retry": async () => voidResponse(),
  "POST /api/session/:id/prompt": async (req, p) => {
    const body = await req.json().catch(() => ({}))
    const text = typeof body.text === "string" ? body.text : ""
    const id = typeof body.id === "string" && body.id ? body.id : nextId("msg")
    const created = now()
    const delivery = body.delivery ?? "steer"
    const files = Array.isArray(body.files)
      ? body.files.filter((file) => {
          const uri = file?.source?.type === "uri" ? file.source.uri : file?.uri
          return typeof uri === "string" && uri.startsWith("file://")
        })
      : []
    if (!messages.has(p.id)) messages.set(p.id, [])
    messages.get(p.id).push({ id, time: { created }, text, type: "user", files })
    emit(durableEvent(p.id, "session.inbox.enqueued", {
      sessionID: p.id,
      inboxID: id,
      item: { type: "user", delivery, payload: { text } },
    }))
    emit(durableEvent(p.id, "session.inbox.delivered", { sessionID: p.id, inboxID: id }))
    return json({ data: { id, sessionID: p.id, time: { created }, type: "user", delivery, payload: { text } } })
  },
  "POST /api/session/:id/interrupt": (_req, p) => {
    streamControllers.get(p.id)?.abort()
    stopFlags.delete(p.id)
    return json({})
  },
  "POST /api/session/:id/move": () => voidResponse(),
  "POST /api/session/:id/view": () => voidResponse(),
  "PUT /api/session/:id/environment": () => voidResponse(),
  "POST /api/session/:id/environment": () => voidResponse(),
  "POST /api/session/:id/command": () => voidResponse(),
  "POST /api/session/:id/synthetic": () => json({}),
  "GET /api/session/:id/message": async (req, p) => {
    const order = new URL(req.url).searchParams.get("order") ?? "desc"
    return json(messageResponse(p.id, order))
  },
  "PATCH /api/session/:id": async (req, p) => {
    const body = await req.json().catch(() => ({}))
    const info = sessions.get(p.id)
    if (!info) return json({ _tag: "NotFoundError", message: `session ${p.id} not found` }, 404)
    if (typeof body.title === "string" && body.title.trim() && body.title !== info.title) {
      info.title = body.title
      info.time.updated = now()
      void saveSessions()
      emit(durableEvent(p.id, "session.renamed", { sessionID: p.id, title: body.title }))
    }
    return voidResponse()
  },
  "DELETE /api/session/:id": async (_req, p) => {
    sessions.delete(p.id)
    messages.delete(p.id)
    void saveSessions()
    emit(durableEvent(p.id, "session.deleted", { sessionID: p.id }, 2))
    return voidResponse()
  },
}

function matchRoute(method, pathname) {
  for (const [key, handler] of Object.entries(routes)) {
    const [routeMethod, routePath] = key.split(" ")
    if (routeMethod !== method) continue
    const routeParts = routePath.split("/")
    const pathParts = pathname.split("/")
    if (routeParts.length !== pathParts.length) continue
    const params = {}
    let ok = true
    for (let i = 0; i < routeParts.length; i++) {
      if (routeParts[i].startsWith(":")) params[routeParts[i].slice(1)] = decodeURIComponent(pathParts[i])
      else if (routeParts[i] !== pathParts[i]) { ok = false; break }
    }
    if (ok) return { handler, params }
  }
  return null
}

function sseResponse() {
  const enc = new TextEncoder()
  let cleanup: (() => void) | undefined
  const stream = new ReadableStream({
    start(controller) {
      const write = (payload) => controller.enqueue(enc.encode(payload))
      subscribers.add(write)
      write(`data: ${JSON.stringify({ id: nextId("evt"), created: now(), type: "server.connected", data: {} })}\n\n`)
      const ka = setInterval(() => {
        try { write(": ping\n\n") } catch { clearInterval(ka) }
      }, 30000)
      cleanup = () => { clearInterval(ka); subscribers.delete(write) }
    },
    cancel() { cleanup?.() },
  })
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" },
  })
}

export function startService(port: number = Number(process.env.BALATRO_PORT) || 4598) {
  return Bun.serve({
  hostname: "127.0.0.1",
  port,
  idleTimeout: 255,
  async fetch(req) {
    const url = new URL(req.url)
    const { pathname } = url
    if (pathname === "/api/event") return sseResponse()
    if (req.method === "POST") log(`[req] ${req.method} ${pathname}`)
    const matched = matchRoute(req.method, pathname)
    if (matched) {
      try {
        return await matched.handler(req, matched.params)
      } catch (err) {
        return json({ _tag: "ServiceError", message: String(err) }, 500)
      }
    }
    return json({ _tag: "NotFoundError", message: `${req.method} ${pathname}` }, 404)
  },
  })
}

export async function probeService(url: string): Promise<{ ok: boolean; version?: string }> {
  try {
    const response = await fetch(`${url}/api/info`, { signal: AbortSignal.timeout(2000) })
    if (!response.ok) return { ok: false }
    const info: any = await response.json()
    const ok =
      typeof info?.pid === "number" &&
      typeof info?.hostname === "string" &&
      typeof info?.paths?.config === "string" &&
      info.paths.config.replace(/\\/g, "/").endsWith("/.config/balatro") &&
      typeof info?.capabilities?.chat === "boolean"
    return { ok, version: ok && typeof info.version === "string" ? info.version : undefined }
  } catch {
    return { ok: false }
  }
}

let owned:
  | { server: ReturnType<typeof startService>; endpoint: { url: string; port: number } }
  | undefined
// Terminal latch: stopService runs during process teardown while the client's reconnect loop may still be
// in flight; once set, ensureService must not start another server.
let stopped = false

export async function ensureService(): Promise<{ url: string; port: number }> {
  if (stopped) throw new Error("balatro service is stopped")
  if (owned) return owned.endpoint
  const port = Number(process.env.BALATRO_PORT) || 4598
  const url = `http://127.0.0.1:${port}`
  try {
    const server = startService()
    owned = { server, endpoint: { url: `http://127.0.0.1:${server.port!}`, port: server.port! } }
    return owned.endpoint
  } catch (err) {
    const probe = await probeService(url)
    if (probe.ok) {
      if (probe.version !== undefined && probe.version !== serviceVersion)
        log(`[balatro] 复用端口 ${port} 上的服务实例 ${probe.version}（当前客户端 ${serviceVersion}）`)
      return { url, port }
    }
    if (!isPortInUse(err)) throw err
    const fallback = startService(0)
    log(`[balatro] 端口 ${port} 被非 balatro 进程占用，已改用临时端口 ${fallback.port}`)
    owned = {
      server: fallback,
      endpoint: { url: `http://127.0.0.1:${fallback.port!}`, port: fallback.port! },
    }
    return owned.endpoint
  }
}

function closeOwned() {
  if (!owned) return
  owned.server.stop(true)
  owned = undefined
}

export function stopService() {
  // Terminal: this process is exiting. Set the latch even when reusing an external instance so an
  // in-flight reconnect cannot start a new server while tearing down. The external instance is left untouched.
  stopped = true
  closeOwned()
}

export async function restartService() {
  // Deliberately not stopService(): that latches shutdown. A restart only replaces the owned server.
  closeOwned()
  return ensureService()
}

function isPortInUse(err: unknown) {
  const code = (err as { code?: string })?.code
  const message = err instanceof Error ? err.message : String(err)
  return code === "EADDRINUSE" || /address already in use|EADDRINUSE/i.test(message)
}

if (import.meta.main) {
  log("[balatro] mode: local")
  const port = Number(process.env.BALATRO_PORT) || 4598
  try {
    const server = startService()
    log(`[balatro] service listening on http://127.0.0.1:${server.port}`)
  } catch (err) {
    const probe = await probeService(`http://127.0.0.1:${port}`)
    if (probe.ok) {
      log(`[balatro] 端口 ${port} 已有服务实例在运行，已复用`)
      log(`[balatro] 若行为异常（旧代码残留），请先执行: lsof -ti :${port} | xargs kill -9`)
      process.exit(0)
    }
    throw err
  }
}
