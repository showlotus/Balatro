import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { run } from "@opencode/tui"
import { Context, Effect, FileSystem } from "effect"
import { Config } from "./config"
import { withBalatroDefaults } from "./config/balatro-defaults"
import { OPENCODE_CHANNEL, OPENCODE_HIGHLIGHTS, OPENCODE_VERSION } from "./version"

if (process.argv.includes("--version") || process.argv.includes("-v")) {
  process.stdout.write(`balatro v${OPENCODE_VERSION}\n`)
  process.exit(0)
}

function argument(name: string) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

const serverFlag = argument("--server")
const session = argument("--session") ?? argument("-s")
const continueSession = process.argv.includes("--continue") || process.argv.includes("-c")

const program = Effect.gen(function* () {
  const config = yield* Config.Service
  const fileSystem = yield* FileSystem.FileSystem
  const runPromise = Effect.runPromiseWith(Context.make(FileSystem.FileSystem, fileSystem))
  const loadService = () => import("@balatro/service/server")
  const ensureService = () => loadService().then((module) => module.ensureService())
  const restartService = () => loadService().then((module) => module.restartService())
  const stopService = () => loadService().then((module) => module.stopService())
  const endpoint = serverFlag
    ? { url: serverFlag, auth: undefined }
    : { url: (yield* Effect.promise(ensureService)).url, auth: undefined }

  const effect = run({
    app: {
      name: "balatro",
      version: OPENCODE_VERSION,
      channel: OPENCODE_CHANNEL,
      highlights: OPENCODE_HIGHLIGHTS,
    },
    server: {
      endpoint,
      local: serverFlag === undefined,
      service:
        serverFlag === undefined
          ? {
              reconnect: async () => {
                const next = await ensureService()
                return { url: next.url, auth: undefined }
              },
              restart: async () => {
                await restartService()
              },
            }
          : undefined,
    },
    args: {
      continue: continueSession,
      sessionID: session,
    },
    config: {
      path: config.path,
      get: () => runPromise(config.get()).then(withBalatroDefaults),
      update: (update) => runPromise(config.update(update)).then(withBalatroDefaults),
    },
    packages: {
      prepare: async () => ({ directory: "" }),
    },
  }) as Effect.Effect<void, unknown, never>

  yield* serverFlag === undefined ? effect.pipe(Effect.ensuring(Effect.promise(stopService))) : effect
})

const main = program.pipe(
  Effect.provide(Config.layer),
  Effect.provide(NodeServices.layer),
  Effect.provide(LayerNode.compile(Global.node)),
  Effect.scoped,
)

NodeRuntime.runMain(main, { disableErrorReporting: true })
