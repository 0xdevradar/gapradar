// The project's .env file, key by key. Locally that file is the one place the
// project's settings live. The serverless host has no such file: there the
// same keys are set in the host's settings and arrive through the environment,
// and a value from the environment always wins over the file.

import { readFileSync } from 'node:fs'

function unquote(value) {
  const quoted =
    value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  return quoted ? value.slice(1, -1) : value
}

export function readDotEnv(file) {
  const values = {}
  let text = ''
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    // No file. That is the normal case on the serverless host.
    return values
  }
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (match === null) continue
    const raw = match[2].trim()
    const value = unquote(raw)
    // A comment after an unquoted value is not part of the value.
    values[match[1]] = value === raw ? value.replace(/\s+#.*$/, '').trim() : value
  }
  return values
}
