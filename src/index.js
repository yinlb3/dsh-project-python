import { Config, OPTION_KEYS, normalizeOptions } from './config.js'
import { resolveInterpreter } from './resolve.js'
import { activateShimDirectory, ensureToolShims } from './shims.js'

export { Config }
export const name = 'dsh-project-python'
export const inject = ['shellEnv', 'systemPrompt', 'workingDirectory']

function assertRuntimeInterfaces(ctx) {
  const missing = []
  if (typeof ctx?.shellEnv?.register !== 'function') missing.push('shellEnv.register')
  if (typeof ctx?.systemPrompt?.section !== 'function') missing.push('systemPrompt.section')
  if (typeof ctx?.workingDirectory?.get !== 'function') missing.push('workingDirectory.get')
  if (missing.length > 0) {
    throw new Error(
      `dsh-project-python: required host service interfaces are missing (${missing.join(', ')}); `
      + 'enable the matching DSH core services before loading this plugin',
    )
  }
}

function sessionCwd(ctx, agent) {
  const session = agent?.session
  if (session === undefined) return undefined
  try {
    const current = ctx.workingDirectory.get(session)
    if (typeof current === 'string' && current !== '') return current
  } catch {
    // Fall back to the session header below.
  }
  const recorded = session.header?.cwd
  return typeof recorded === 'string' && recorded !== '' ? recorded : undefined
}

function promptText(shimActive, toolShims) {
  const toolsNote = shimActive && toolShims
    ? ' Console tools installed in the selected Python environment (for example ipython) are shimmed too and follow the same interpreter choice.'
    : ''
  const body = shimActive
    ? 'Python: when a project interpreter is available, `python`, `python3`, `pip`, and `pip3` in shell calls resolve to it through a PATH shim, and `DSH_PYTHON` (PowerShell `$env:DSH_PYTHON`, bash `$DSH_PYTHON`) holds its path.'
    : 'Python: when `DSH_PYTHON` is set in the shell environment, run Python with that interpreter (PowerShell: `& $env:DSH_PYTHON script.py`; bash: `"$DSH_PYTHON" script.py`).'
  return body + toolsNote + ' Prefer running Python scripts for data and Office work over reading raw data into the conversation.'
}

export function apply(ctx, config = {}) {
  assertRuntimeInterfaces(ctx)
  const options = normalizeOptions(config)
  const knownToolShims = new Set()
  const log = (message) => {
    try {
      ctx.logger?.warn?.(message)
    } catch {
      // The logger is optional.
    }
  }

  ctx.effect(() => {
    let activeShim
    let disposePrompt

    const startShim = () => {
      if (activeShim !== undefined) return
      try {
        activeShim = activateShimDirectory(options, knownToolShims)
      } catch (error) {
        log(`dsh-project-python: PATH shim setup failed: ${String(error)}`)
      }
    }

    const stopShim = () => {
      if (activeShim === undefined) return
      activeShim.restore()
      activeShim = undefined
    }

    const refreshPrompt = () => {
      disposePrompt?.()
      disposePrompt = ctx.systemPrompt.section({
        name: 'project-python',
        order: 121,
        text: promptText(activeShim !== undefined, options.toolShims),
        retirement: 'The project Python interpreter variable is no longer provided. Its guidance no longer applies.',
      })
    }

    if (options.pathShim) startShim()
    refreshPrompt()

    const disposeEnvironment = ctx.shellEnv.register({
      name: 'project-python',
      variables: {
        DSH_PYTHON: {
          description: 'Absolute path of the Python interpreter selected for the Session current project directory.',
        },
      },
      resolve(execution) {
        const cwd = sessionCwd(ctx, execution.agent)
        const interpreter = cwd === undefined ? undefined : resolveInterpreter(cwd, options)
        if (interpreter !== undefined && activeShim !== undefined && options.toolShims) {
          try {
            ensureToolShims(activeShim.directory, interpreter, knownToolShims)
          } catch (error) {
            log(`dsh-project-python: tool shim setup failed for ${interpreter}: ${String(error)}`)
          }
        }
        return interpreter === undefined ? {} : { DSH_PYTHON: interpreter }
      },
    })

    const syncVolatile = () => {
      const fresh = normalizeOptions(config)
      const prevPathShim = options.pathShim
      const prevToolShims = options.toolShims
      Object.assign(options, fresh)
      if (options.pathShim && !prevPathShim) {
        startShim()
        refreshPrompt()
      } else if (!options.pathShim && prevPathShim) {
        stopShim()
        refreshPrompt()
      } else if (options.toolShims !== prevToolShims) {
        refreshPrompt()
      }
    }

    const offVolatileEvent = typeof ctx.on === 'function'
      ? ctx.on('loader/volatile-update', syncVolatile)
      : undefined
    const refUnsubscribes = []
    for (const key of OPTION_KEYS) {
      const ref = config?.[key]
      if (ref !== null && typeof ref === 'object' && typeof ref.get === 'function' && typeof ref.subscribe === 'function') {
        const unsubscribe = ref.subscribe(() => syncVolatile())
        if (typeof unsubscribe === 'function') refUnsubscribes.push(unsubscribe)
      }
    }

    return () => {
      offVolatileEvent?.()
      for (const unsubscribe of refUnsubscribes) unsubscribe()
      disposePrompt?.()
      disposeEnvironment()
      stopShim()
    }
  })
}
