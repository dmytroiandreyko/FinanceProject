#!/usr/bin/env node
/**
 * Сканер секретів у репозиторії (без зовнішніх залежностей).
 *   node scripts/scan-secrets.mjs            — файли, що відстежуються git
 *   node scripts/scan-secrets.mjs --history  — плюс усі додані рядки в історії комітів
 * Знайдені значення маскуються. Код виходу 1, якщо є знахідки (для CI).
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const RULES = [
  ['AWS access key', /AKIA[0-9A-Z]{16}/g],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{36,}/g],
  ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['Slack token', /xox[baprs]-[A-Za-z0-9-]{10,}/g],
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/g],
  ['Google OAuth secret', /GOCSPX-[A-Za-z0-9_-]{20,}/g],
  ['Stripe key', /sk_(live|test)_[0-9a-zA-Z]{20,}/g],
  ['JWT', /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ['Gmail app password', /(SMTP_PASS|PASSWORD)\s*[=:]\s*["']?[a-z]{4} ?[a-z]{4} ?[a-z]{4} ?[a-z]{4}["']?/gi],
  ['Database URL with password', /postgres(ql)?:\/\/[^:\s/]+:([^@\s]+)@([^/\s:]+)/g],
  ['Hard-coded secret', /(password|passwd|secret|api_?key|token|smtp_pass|client_secret)\s*[:=]\s*["'][^"'\s]{8,}["']/gi],
]

/** Дозволені збіги: документовані локальні значення для розробки */
const ALLOW = [
  (rule, text) => rule === 'Database URL with password' && /@(localhost|127\.0\.0\.1|db)\b/.test(text) && /:postgres@/.test(text),
]

const SKIP = /(package-lock\.json|\.(png|jpe?g|ico|woff2?|ttf|pdf|xlsx))$/

const mask = (s) => (s.length <= 10 ? s.slice(0, 3) : s.slice(0, 8)) + '…'

function scan(text, where, out) {
  for (const [name, rx] of RULES) {
    for (const m of text.matchAll(rx)) {
      if (ALLOW.some((ok) => ok(name, m[0]))) continue
      const line = text.slice(0, m.index).split('\n').length
      out.push({ rule: name, where, line, match: mask(m[0]) })
    }
  }
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
const findings = []

for (const file of git('ls-files').split('\n').filter(Boolean)) {
  if (SKIP.test(file)) continue
  try {
    scan(readFileSync(file, 'utf8'), file, findings)
  } catch {
    /* бінарний або видалений файл */
  }
}

let commits = 0
if (process.argv.includes('--history')) {
  let commit = ''
  let file = ''
  for (const l of git('log', '--all', '-p', '--no-color', '--format=COMMIT %h').split('\n')) {
    if (l.startsWith('COMMIT ')) {
      commit = l.slice(7)
      commits++
    } else if (l.startsWith('+++ b/')) file = l.slice(6)
    else if (l.startsWith('+') && !l.startsWith('+++') && !SKIP.test(file)) scan(l.slice(1), `${commit}:${file}`, findings)
  }
}

const unique = [...new Map(findings.map((f) => [`${f.rule}|${f.match}|${f.where.split(':').at(-1)}`, f])).values()]
console.log(`Перевірено файлів: ${git('ls-files').split('\n').filter(Boolean).length}${commits ? `, комітів: ${commits}` : ''}`)
if (unique.length === 0) {
  console.log('Секретів не знайдено.')
} else {
  console.log(`Знайдено можливих секретів: ${unique.length}`)
  for (const f of unique) console.log(`  [${f.rule}] ${f.where}:${f.line}  ${f.match}`)
  process.exitCode = 1
}
