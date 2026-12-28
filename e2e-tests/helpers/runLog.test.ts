import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { pruneRunLogs, startRunLogCapture } from './runLog'

let dir: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runlog-test-'))
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

function writeLog(name: string): void {
  fs.writeFileSync(path.join(dir, name), name)
}

describe('pruneRunLogs', () => {
  it('keeps the newest logs and leaves unrelated files alone', () => {
    for (const stamp of ['01', '02', '03', '04']) {
      writeLog(`wdio-local-2026-01-${stamp}.log`)
    }
    writeLog('other.log')

    pruneRunLogs(dir, 2)

    expect(fs.readdirSync(dir).sort()).toEqual([
      'other.log',
      'wdio-local-2026-01-03.log',
      'wdio-local-2026-01-04.log',
    ])
  })
})

describe('startRunLogCapture', () => {
  it('prunes old logs so five remain, including the new run', async () => {
    for (const stamp of ['01', '02', '03', '04', '05']) {
      writeLog(`wdio-local-2026-01-${stamp}.log`)
    }

    const stop = startRunLogCapture(dir)
    await stop()

    const names = fs
      .readdirSync(dir)
      .filter((name) => name.startsWith('wdio-local-'))
      .sort()
    expect(names).toHaveLength(5)
    expect(names[0]).toBe('wdio-local-2026-01-02.log')
  })

  it('tees stdout and stderr to the log and restores the writers', async () => {
    const realStdoutWrite = process.stdout.write
    const realStderrWrite = process.stderr.write
    const forwarded: string[] = []
    const stdoutStub = ((chunk: string | Uint8Array) => {
      forwarded.push(`out:${String(chunk)}`)
      return true
    }) as typeof process.stdout.write
    const stderrStub = ((chunk: string | Uint8Array) => {
      forwarded.push(`err:${String(chunk)}`)
      return true
    }) as typeof process.stderr.write

    try {
      process.stdout.write = stdoutStub
      process.stderr.write = stderrStub
      const stop = startRunLogCapture(dir)
      expect(process.stdout.write).not.toBe(stdoutStub)
      expect(process.stderr.write).not.toBe(stderrStub)

      process.stdout.write('out-line\n')
      process.stderr.write('err-line\n')
      await stop()

      expect(process.stdout.write).toBe(stdoutStub)
      expect(process.stderr.write).toBe(stderrStub)
    } finally {
      process.stdout.write = realStdoutWrite
      process.stderr.write = realStderrWrite
    }

    expect(forwarded).toEqual(['out:out-line\n', 'err:err-line\n'])
    const [logName] = fs.readdirSync(dir)
    expect(fs.readFileSync(path.join(dir, logName), 'utf8')).toBe(
      'out-line\nerr-line\n',
    )
  })

  it('forwards the explicit encoding to the log', async () => {
    const realStdoutWrite = process.stdout.write
    const stdoutStub = (() => true) as typeof process.stdout.write

    try {
      process.stdout.write = stdoutStub
      const stop = startRunLogCapture(dir)
      process.stdout.write('4552524f520a', 'hex')
      await stop()
    } finally {
      process.stdout.write = realStdoutWrite
    }

    const [logName] = fs.readdirSync(dir)
    expect(fs.readFileSync(path.join(dir, logName), 'utf8')).toBe('ERROR\n')
  })
})
