// Looks for known security problems in the packages the app is built from,
// and fails (exit code 1) if there is one, so that the daily workflow
// (.github/workflows/security-check.yml) turns red and GitHub sends the
// owner an email about it. Run by hand: npm run security-check
//
// It asks npm's own advisory database ("npm audit") about the exact versions
// in package-lock.json. "--package-lock-only" reads only the lockfile:
// nothing is installed and no package's code runs.
//
// Every severity counts, low included (the owner, 2026-12-17: "security
// issues in general"). What to do about one: docs/supply-chain.md,
// "Security alerts".

import { execFileSync } from 'node:child_process'

// Advisories looked at and found not to affect us, which can't be fixed
// yet: each one is explained in docs/supply-chain.md, "Known alerts, not
// fixable yet", and removed from here once fixed. Without this, the check
// would stay red for weeks over something already decided.
const KNOWN = [
  // 'GHSA-xxxx-xxxx-xxxx',
]

function runAudit() {
  try {
    return execFileSync('npm', ['audit', '--package-lock-only', '--json'], { encoding: 'utf8' })
  } catch (error) {
    // npm audit exits with an error when it finds something; its report is
    // still printed. No report at all means npm itself failed (no network).
    if (error.stdout) return error.stdout
    throw error
  }
}

const report = JSON.parse(runAudit())
if (report.error) {
  console.error('npm audit failed:', report.error.summary || report.error)
  process.exit(2)
}

// npm lists each vulnerable package; "via" holds the advisories themselves
// (objects) or the name of the package it comes through (strings).
const advisories = new Map()
for (const pkg of Object.values(report.vulnerabilities || {})) {
  for (const via of pkg.via) {
    if (typeof via !== 'object') continue
    const id = via.url.split('/').pop()
    advisories.set(id, { ...via, id })
  }
}

const found = [...advisories.values()].filter((a) => !KNOWN.includes(a.id))
const known = advisories.size - found.length

if (found.length === 0) {
  console.log(`No security problems found${known ? ` (${known} known, see docs/supply-chain.md)` : ''}.`)
  process.exit(0)
}

console.log(`Security problems found: ${found.length}\n`)
for (const a of found) {
  console.log(`${a.severity.toUpperCase()}: ${a.name} ${a.range}`)
  console.log(`  ${a.title}`)
  console.log(`  ${a.url}\n`)
}
console.log('What to do: docs/supply-chain.md, "Security alerts". A fix is usually')
console.log('a Dependabot pull request already open, or "npm audit fix".')
process.exit(1)
