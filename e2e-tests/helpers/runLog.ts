import fs from 'node:fs'
import path from 'node:path'

const LOG_PREFIX = 'wdio-local-'
const KEEP_LOGS = 5

export function pruneRunLogs(dir: string, keep = KEEP_LOGS): void {
  const names = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith(LOG_PREFIX) && name.endsWith('.log'))
    .sort()
  for (const name of names.slice(0, Math.max(0, names.length - keep))) {
    fs.rmSync(path.join(dir, name), { force: true })
  }
}

export function startRunLogCapture(dir: string): () => Promise<void> {
  fs.mkdirSync(dir, { recursive: true })
  // Why: prune before creating the new log so KEEP_LOGS files remain after
  // this run.
  pruneRunLogs(dir, KEEP_LOGS - 1)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  // Why: two runs started in the same millisecond generate the same stamp;
  // append mode avoids the default 'w' truncating the existing log.
  const log = fs.createWriteStream(
    path.join(dir, `${LOG_PREFIX}${stamp}.log`),
    { flags: 'a' },
  )
  let teeActive = true
  // Why: a log write failure must not crash the E2E suite; disable the tee and
  // let stop() resolve without waiting for the failed stream.
  log.on('error', () => {
    teeActive = false
  })
  // Why: wdio's outputDir makes each @wdio/runner worker open wdio.log with
  // truncation (enableFileLogging), so per-worker logs overwrite each other
  // and the launcher's full-run logs are not retained; tee stdout/stderr to
  // keep one complete log per run.
  const patch = (stream: NodeJS.WriteStream): void => {
    const original = stream.write.bind(stream)
    stream.write = ((...args: Parameters<NodeJS.WriteStream['write']>) => {
      if (teeActive) {
        const [chunk, encoding] = args
        if (typeof chunk === 'string' && typeof encoding === 'string') {
          log.write(chunk, encoding as BufferEncoding)
        } else {
          log.write(chunk)
        }
      }
      return original(...args)
    }) as NodeJS.WriteStream['write']
  }
  const stdoutWrite = process.stdout.write
  const stderrWrite = process.stderr.write
  patch(process.stdout)
  patch(process.stderr)
  return () => {
    const { promise, resolve } = Promise.withResolvers<void>()
    process.stdout.write = stdoutWrite
    process.stderr.write = stderrWrite
    if (teeActive) {
      log.end(resolve)
    } else {
      resolve()
    }
    return promise
  }
}
