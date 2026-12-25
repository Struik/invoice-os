// RED-then-GREEN spec for LAND-04-02 (task-556). Transcribes every row of the
// architect's Test Specs table. SSR via renderToStaticMarkup, no jsdom — same
// idiom as DemoModal.render.test.tsx (vitest.config.ts: environment 'node').
//
// Measured SSR facts (task-556): React 19 emits no <!-- --> separators, so
// `{GA_RETENTION_MONTHS} months` renders as the literal "14 months". ASCII `'`
// escapes to &#x27; but the typographic curly quote does not, so every needle
// below is apostrophe-, ampersand- and quote-free.
//
// Adversarial coverage for the claims this file does not pin lives in
// Privacy.claims.test.tsx.
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripComments } from '@invoice-os/api-client/strip-comments'

import { AI_PROVIDER_HOST, ANALYTICS_DEFAULT_SENTENCE, APP_LABELS, GA_RETENTION_MONTHS, PRIVACY_CONTACT, PROSE_MAX_WIDTH, Privacy, READINESS_CONFIRM_HOURS, READINESS_MAIL_FROM } from './Privacy'
import { CONSENT_TEXT } from './demoForm'
import { READINESS_CONSENT_TEXT } from '../readinessConsent'
import { APP_NOTICE_BODY, CookieNotice } from './CookieNotice'
import { PRODUCTION_HOSTNAMES, submissionUrl } from '../hubspot'
import { APP_HOSTNAMES, SHARED_COOKIE_DOMAIN } from '../hubspot'
import { BLOG_BASE, LIBRARY_BASE } from '../sitePaths'
import { CONSENT_DEFAULT_ANALYTICS } from '../consent'
import { MARKETING_CONSENT_TEXT } from './MarketingConsent'
import {
  accountmailFrom,
  aiModelVendors,
  eraseDeletesMailUnsubscribes,
  eraseDeletesHeldChecks,
  readSource,
  eraseDeletesReadinessChecks,
  readinessConfirmMailHours,
  readinessContactOnlyAtThePress,
  readinessHeldHours,
  readinessLinkWorksOnce,
  everyMailCarriesTheUnsubscribeFooter,
  optInSkipsAnUnsubscribedAddress,
  signupKeepsAnUnsubscribeCode,
  unsubscribeOptsOutOfMarketingOnly,
  unsubscribePageContact,
  ipCountIsHashed,
  readinessCheckColumns,
  readinessConsentIsMarketing,
  authSmtpHost,
  clientsSendConsentTime,
  crmTags,
  deliveryIsQueued,
  demoPostsToOurServerAfterHubSpot,
  registrantCompanyIsWorkspaceName,
  gatewayStampsRegisterConsentTime,
  hubspotCrmKeys,
  hubspotFormsKeys,
  resendContactKeys,
  resendSkipsUntickedDemoBooker,
  ruleMarketingBroadcastCarriesUnsubscribe,
  BLOG_CHAT_PARAGRAPH,
  ACCOUNT_RECORD_SENTENCES,
  auditLogDeletes,
  DELETION_SENTENCES,
  appLabels,
  onlyActiveMemberDeletesWorkspace,
  workspaceExportIsMerged,
} from './privacyCodeFacts.test.util'

const SRC_DIR = fileURLToPath(new URL('.', import.meta.url))
const PRIVACY_TSX = join(SRC_DIR, 'Privacy.tsx')
const INDEX_HTML = join(SRC_DIR, '..', '..', 'index.html')
const APP_SRC = join(SRC_DIR, '..', '..', '..', 'app', 'src')
const PACKAGES_DIR = join(SRC_DIR, '..', '..', '..', '..', 'packages')
const OPS_CONSOLE_SRC = join(SRC_DIR, '..', '..', '..', 'ops-console', 'src')
const LIBRARY_ADDR = `${PRODUCTION_HOSTNAMES[0]}${LIBRARY_BASE}`
const BLOG_ADDR = `${PRODUCTION_HOSTNAMES[0]}${BLOG_BASE}`
const SUPPORT_CONSOLE_SRC = join(SRC_DIR, '..', '..', '..', 'support-console', 'src')

// Finds the first tag matching `re`. Uses vitest's own `expect` rather than a
// thrown error so a miss is a failing assertion, not a collection error.
function extractTag(html: string, re: RegExp): string {
  const match = html.match(re)
  expect(match, `expected to find a tag matching ${re}`).not.toBeNull()
  return match![0]
}

// Same recursive walk as frontend/app/src/envPosture.test.ts. Test files are
// excluded — they would carry the forbidden strings as fixtures.
function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(path))
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(path)
  }
  return out
}

// The D7 guard's list, hoisted at LAND-05-03 so the narrowing is assertable rather
// than buried in a loop. It is an instrument, not scaffolding: a preference centre
// still does not exist, and it was proven non-vacuous against a planted hit at
// LAND-05-01's QA. LAND-05-03 narrows it to the terms that stay wrong once the notice
// mounts; `banner` and `Reject` come off only because the rewritten copy names the
// real control.
const FORBIDDEN_WITHDRAWAL_TERMS: readonly string[] = ['preference centre', 'preference center']

// The same loop the guard runs, exposed so the narrowed list can be proven non-vacuous
// against a planted string instead of being trusted.
function firstForbiddenHit(text: string, terms: readonly string[]): string | null {
  for (const term of terms) {
    if (text.includes(term)) return term
  }
  return null
}

describe('Privacy SSR render (LAND-04-02)', () => {
  const html = renderToStaticMarkup(createElement(Privacy))

  it('D4: all three processors are named', () => {
    expect(html).toContain('Google')
    expect(html).toContain('HubSpot')
    expect(html).toContain('Sentry')
  })

  it('D4: each processors location is stated', () => {
    expect(html).toContain('United States')
    expect(html).toContain('EU servers')
    expect(html).toContain('in the EU')
  })

  it('C7: the US claim is about processing, not the collection endpoint', () => {
    expect(html).toContain('Google LLC')
    expect(html).toContain('United States')
    expect(html).not.toContain('directly to servers')
  })

  it('C7 (NEW): the regional collection host is named', () => {
    expect(html).toContain('region1.google-analytics.com')
  })

  it('D5: the retention figure is the exported constant', () => {
    expect(html).toContain(`${GA_RETENTION_MONTHS} months`)
  })

  it('D5: the retention figure appears exactly once', () => {
    const matches = html.match(/\d+ months/g) ?? []
    expect(matches.length).toBe(1)
  })

  it('C8 (NEW): the retention constant is the operator-confirmed value', () => {
    // Non-vacuous half: the two rows above pass whatever this constant says.
    expect(GA_RETENTION_MONTHS).toBe(14)
  })

  it('D6: the consent sentence is quoted from demoForm, not retyped', () => {
    expect(html).toContain(CONSENT_TEXT)
  })

  it('D6: the component imports CONSENT_TEXT rather than duplicating it', () => {
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*CONSENT_TEXT[^}]*\}\s*from\s*['"]\.\/demoForm['"]/)
  })

  it('D7: the withdrawal section names only mechanisms that exist', () => {
    expect(html).toContain('tools.google.com/dlpage/gaoptout')
    // Same helper the planted-hit control below runs, so the control proves THIS
    // loop still discriminates rather than a lookalike one.
    const hit = firstForbiddenHit(html, FORBIDDEN_WITHDRAWAL_TERMS)
    expect(hit, `withdrawal section mentions "${hit}"`).toBeNull()
  })

  it('D7: the page carries the default-state sentence', () => {
    expect(html).toContain(ANALYTICS_DEFAULT_SENTENCE)
  })

  it('D7 (NEW): the default-state sentence is the reviewed wording', () => {
    // Without this pin, softening the constant changes both sides of the row
    // above and it stays green.
    expect(ANALYTICS_DEFAULT_SENTENCE).toBe('Analytics is off unless you turn it on.')
  })

  it('W4 (NEW): the opt-out is a real link, not just text', () => {
    expect(html).toContain('href="https://tools.google.com/dlpage/gaoptout"')
  })

  it('D13: the mock sign-in personas address never reaches the page (PERMANENT — never delete)', () => {
    expect(html).not.toContain('e.iroha@ascomply.com')
  })

  it('D13 (FLIPPED): the supplied contact address is on the page', () => {
    expect(html).toContain('richy@ascomply.com')
  })

  it('D13 (FLIPPED): the contact is a working mailto link built from the constant', () => {
    expect(html).toContain('href="mailto:richy@ascomply.com"')
  })

  it('C19 (NEW): the contact constant is the address the user supplied', () => {
    expect(PRIVACY_CONTACT).toBe('richy@ascomply.com')
  })

  it('C19 (NEW): the placeholder token never ships', () => {
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).not.toContain('NOT_YET_SUPPLIED')
  })

  it('D12: the prose measure is still the reviewed value', () => {
    expect(PROSE_MAX_WIDTH).toBe(720)
  })

  it('D12: the declared measure is published to the DOM for the browser spec', () => {
    const tag = extractTag(html, /<[^>]*data-testid="privacy-prose"[^>]*>/)
    expect(tag).toContain('data-prose-max="720"')
  })

  it('D14: both locators the browser spec depends on are present, exactly once each', () => {
    const containerMatches = html.match(/data-testid="privacy-container"/g) ?? []
    const proseMatches = html.match(/data-testid="privacy-prose"/g) ?? []
    expect(containerMatches.length, 'privacy-container testid missing').toBe(1)
    expect(proseMatches.length, 'privacy-prose testid missing').toBe(1)
  })

  it('C10: the font flow is disclosed', () => {
    expect(html).toContain('fonts')
    expect(html).toContain('it is not behind any consent check')
    expect(html).not.toContain('it is the one flow on this site with no gate')
  })

  it('C10 (NEW): the fonts host named on the page is the host the site requests', () => {
    const indexHtml = readFileSync(INDEX_HTML, 'utf8')
    expect(indexHtml).toContain('https://fonts.googleapis.com/css2?family=Manrope')
    expect(html).toContain('fonts.googleapis.com')
  })

  it('C12: every answer the demo form sends is enumerated', () => {
    for (const term of ['work email', 'company', 'role', 'taxpayer size', 'monthly invoice volume']) {
      expect(html, `missing "${term}"`).toContain(term)
    }
  })

  it('C3 (NEW): the hostname on the page is the one the gate allowlists', () => {
    // Load-bearing: a second allowlisted host would make "and nowhere else" false.
    expect(PRODUCTION_HOSTNAMES.length, 'PRODUCTION_HOSTNAMES must have exactly one entry').toBe(1)
    expect(html).toContain(PRODUCTION_HOSTNAMES[0])
  })

  it('C15 (NEW): the HubSpot region named on the page is the region the code posts to', () => {
    expect(submissionUrl({ portalId: 'p', formGuid: 'g' })).toContain('api-eu1')
    expect(html).toContain('EU servers')
  })

  it('D8: the component logs nothing', () => {
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).not.toContain('console.')
  })

  it('control: non-vacuous render', () => {
    expect(html.length).toBeGreaterThan(0)
    expect(html).toContain('<h1')
  })
})

// The signed-in product and its import closure (relative and @invoice-os/* workspace
// imports) load the Google tag; the consoles carry no GA and no chat. Scans read code with comments stripped.
const GA_NEEDLES = ['gtag', 'googletagmanager', 'google-analytics', 'vite_ga_']
const CHAT_NEEDLES = ['hs-scripts', '_hsq', 'hubspotconversations', 'hubspotchat']
const RESOLVE_SUFFIXES = ['.ts', '.tsx', '/index.ts']

const code = (file: string) => stripComments(readFileSync(file, 'utf8'))

// Maps `@invoice-os/<pkg>[/sub]` to the source file its package.json exports name.
function workspaceImport(spec: string, packagesDir: string): string | null {
  const m = spec.match(/^@invoice-os\/([^/]+)(\/.+)?$/)
  if (!m) return null
  const pkgDir = join(packagesDir, m[1])
  const manifest = join(pkgDir, 'package.json')
  if (!existsSync(manifest)) return null
  const target = JSON.parse(readFileSync(manifest, 'utf8')).exports?.[m[2] ? `.${m[2]}` : '.']
  if (typeof target !== 'string' || !/\.tsx?$/.test(target)) return null
  const file = join(pkgDir, target)
  return existsSync(file) ? file : null
}

function importClosure(roots: string[], packagesDir = PACKAGES_DIR): Set<string> {
  const seen = new Set<string>()
  const queue = [...roots]
  while (queue.length > 0) {
    const file = queue.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    for (const m of code(file).matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      let hit: string | null | undefined
      if (m[1].startsWith('.')) {
        const base = join(dirname(file), m[1])
        hit = RESOLVE_SUFFIXES.map((x) => base + x).find((c) => existsSync(c) && statSync(c).isFile())
      } else {
        hit = workspaceImport(m[1], packagesDir)
      }
      if (hit && !/\.test\.tsx?$/.test(hit)) queue.push(hit)
    }
  }
  return seen
}

function gaHits(files: string[]): string[] {
  const combined = files.map(code).join('\n').toLowerCase()
  return GA_NEEDLES.filter((n) => combined.includes(n))
}

describe('C2 code scan: the app loads the Google tag and the consoles carry no Google Analytics', () => {
  it('C2 code scan: the signed-in product loads the Google tag through analytics.ts', () => {
    const appFiles = sourceFiles(APP_SRC)
    expect(appFiles.length, 'scan found too few app files').toBeGreaterThanOrEqual(20)
    const files = [...importClosure(appFiles)]
    const combined = files.map(code).join('\n').toLowerCase()
    expect(combined, 'control: createRoot not found').toContain('createroot')
    const names = files.map((f) => f.slice(f.lastIndexOf('/') + 1))
    expect(names, 'control: the closure reaches hubspotChat.ts').toContain('hubspotChat.ts')
    expect(names, 'control: the closure reaches consent.ts').toContain('consent.ts')
    expect(names, 'the closure reaches analytics.ts').toContain('analytics.ts')
    expect(files.some((f) => f.startsWith(join(PACKAGES_DIR, 'monitoring'))), 'control: the closure reaches @invoice-os/monitoring').toBe(true)
    expect(files.some((f) => f.startsWith(join(PACKAGES_DIR, 'api-client'))), 'control: the closure reaches @invoice-os/api-client').toBe(true)
    expect(gaHits(files)).toContain('googletagmanager')
    const chat = code(join(APP_SRC, 'chat.ts'))
    expect(chat).toContain('ensureTag(')
    expect(chat).toContain('APP_HOSTNAMES')
  })

  it('C2: a Google Analytics reference in a workspace package the app imports is found', () => {
    const dir = mkdtempSync(join(tmpdir(), 'c2-walk-'))
    try {
      const pkgs = join(dir, 'packages')
      mkdirSync(join(pkgs, 'fake', 'src'), { recursive: true })
      writeFileSync(join(pkgs, 'fake', 'package.json'), JSON.stringify({ exports: { '.': './src/index.ts' } }))
      writeFileSync(join(pkgs, 'fake', 'src', 'index.ts'), "// gtag in a comment\nexport const x = () => window.gtag('config')\n")
      writeFileSync(join(dir, 'main.ts'), "import { x } from '@invoice-os/fake'\nx()\n")
      const files = [...importClosure([join(dir, 'main.ts')], pkgs)]
      expect(files.some((f) => f.endsWith('fake/src/index.ts')), 'walk did not follow the workspace import').toBe(true)
      expect(gaHits(files)).toEqual(['gtag'])
      writeFileSync(join(pkgs, 'fake', 'src', 'index.ts'), "// gtag in a comment only\nexport const x = 1\n")
      expect(gaHits([...importClosure([join(dir, 'main.ts')], pkgs)])).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.each([
    ['frontend/ops-console/src', OPS_CONSOLE_SRC],
    ['frontend/support-console/src', SUPPORT_CONSOLE_SRC],
  ])('C2: the consoles carry no Google Analytics and no HubSpot chat reference (%s)', (label, dir) => {
    const files = sourceFiles(dir)
    expect(files.length, `${label}: scan found too few files`).toBeGreaterThanOrEqual(20)
    const combined = files.map(code).join('\n').toLowerCase()
    expect(combined, `${label}: createRoot not found`).toContain('createroot')
    for (const needle of [...GA_NEEDLES, ...CHAT_NEEDLES]) expect(combined, `${label} references "${needle}"`).not.toContain(needle)
  })

  it('C2: the signed-in product loads the chat the page names', () => {
    const imports = sourceFiles(APP_SRC).flatMap((f) =>
      Array.from(readFileSync(f, 'utf8').matchAll(/from\s*['"]([^'"]+)['"]/g), (m) => m[1]),
    )
    expect(imports.some((i) => i.endsWith('landing/src/hubspotChat')), 'no app source imports the chat module').toBe(true)
  })
})

// T1-7 (LAND-05-01). The two pins above compare ANALYTICS_DEFAULT_SENTENCE to
// itself, so the published page can state the opposite of the code's actual
// default and stay green. These tie the prose to CONSENT_DEFAULT_ANALYTICS.
//
// Two-sided and fail-closed on purpose: copy matching neither vocabulary, or
// both, fails rather than passes, so a reword cannot silently decouple the
// disclosure from the gate. It reads polarity, never a particular wording.
const CLAIMS_ON = [
  /\bis on\b/i,
  /\bon unless\b/i,
  /\bon by default\b/i,
  /\benabled by default\b/i,
  /\bturned on\b/i,
  /\bcounted from the moment\b/i,
]

const CLAIMS_OFF = [
  /\bis off\b/i,
  /\boff until\b/i,
  /\boff by default\b/i,
  /\bdisabled by default\b/i,
  /\bnothing is (?:sent|measured|collected|loaded)\b/i,
  /\bonly (?:runs|loads|starts|measures)\b/i,
  /\bonly (?:after|once|if|when) you\b/i,
  /\b(?:until|after) you (?:accept|agree|allow|choose|turn it on)\b/i,
  /\bopt[- ]in\b/i,
]

type DefaultClaim = 'on' | 'off' | 'unreadable' | 'contradictory'

function classifyDefaultClaim(text: string): DefaultClaim {
  const on = CLAIMS_ON.some((re) => re.test(text))
  const off = CLAIMS_OFF.some((re) => re.test(text))
  if (on && off) return 'contradictory'
  if (on) return 'on'
  if (off) return 'off'
  return 'unreadable'
}

describe('T1-7: the published default-state claim tracks CONSENT_DEFAULT_ANALYTICS', () => {
  const html = renderToStaticMarkup(createElement(Privacy))

  it('control: the classifier discriminates and is not answering everything the same way', () => {
    expect(classifyDefaultClaim('Analytics is on unless you turn it off in your browser.')).toBe('on')
    expect(classifyDefaultClaim('Analytics is off until you accept.')).toBe('off')
    expect(classifyDefaultClaim('Nothing is measured until you choose Accept.')).toBe('off')
    expect(classifyDefaultClaim('The demo form posts to HubSpot.')).toBe('unreadable')
    expect(classifyDefaultClaim('Analytics is on by default and off until you accept.')).toBe('contradictory')
  })

  it('control: the sentence being classified is the one the page actually renders', () => {
    expect(html.length).toBeGreaterThan(0)
    expect(html).toContain(ANALYTICS_DEFAULT_SENTENCE)
  })

  it('the page claims analytics is on by default if and only if the code default is granted', () => {
    const claim = classifyDefaultClaim(ANALYTICS_DEFAULT_SENTENCE)
    expect(claim, `no readable default in: "${ANALYTICS_DEFAULT_SENTENCE}"`).not.toBe('unreadable')
    expect(claim, `both defaults claimed in: "${ANALYTICS_DEFAULT_SENTENCE}"`).not.toBe('contradictory')
    expect(
      claim === 'on',
      `page claims "${claim}" by default, CONSENT_DEFAULT_ANALYTICS is ${CONSENT_DEFAULT_ANALYTICS}`,
    ).toBe(CONSENT_DEFAULT_ANALYTICS)
  })

  it('the shipped disclosure does not claim analytics is on by default', () => {
    expect(classifyDefaultClaim(ANALYTICS_DEFAULT_SENTENCE)).toBe('off')
  })
})

// T3-15, T3-17 and T3-18. Oracles only: the published wording still needs the user's
// line-by-line sign-off, so nothing below pins a sentence this file invented. Each spec
// ties the published claim to something the CODE decides — the control's own button
// labels, or the qualifier the page already uses six lines further down.
//
// Privacy renders in ISOLATION here (renderToStaticMarkup of the component, not the
// App tree), so the mounted notice never enters this markup: the guards below trip
// only on the privacy page's own prose, which is the point.

const NOTICE_DENIALS: readonly string[] = [
  'This site has no privacy control of its own yet',
  'no notice, no toggle, no settings page',
  'One that lets you choose is being built',
  'Until it ships',
]

// Wording the page ALREADY uses for the same condition (the cookies section). The
// classifier reads for a consent condition, never for a particular sentence.
const CONSENT_QUALIFIERS: readonly RegExp[] = [
  /\bif you have allowed analytics\b/i,
  /\bonce you have allowed analytics\b/i,
  /\bonly (?:if|once|after|when) you\b/i,
  /\bunless you (?:have )?(?:allowed|accepted|turned it on)\b/i,
  /\bafter you (?:allow|accept|choose)\b/i,
]

function carriesConsentQualifier(text: string): boolean {
  return CONSENT_QUALIFIERS.some((re) => re.test(text))
}

describe('T3-15/T3-17/T3-18: the page describes the control that now exists', () => {
  const html = renderToStaticMarkup(createElement(Privacy))
  const noticeHtml = renderToStaticMarkup(
    createElement(CookieNotice, { current: null, suppressed: false, onChoose: () => undefined }),
  )

  function paragraphContaining(needle: string): string {
    const hits = html.split('</p>').filter((segment) => segment.includes(needle))
    expect(hits.length, `expected exactly one paragraph containing "${needle}"`).toBe(1)
    return hits[0]
  }

  it('control: both renders resolved', () => {
    expect(html.length).toBeGreaterThan(0)
    expect(html).toContain('<h1')
    expect(noticeHtml.length).toBeGreaterThan(0)
    expect(noticeHtml).toContain('cookie-note')
  })

  it('control: the qualifier classifier discriminates on shipped copy', () => {
    // Positive: the cookies section already carries the condition this spec asks the
    // other two sentences to carry. Negative: an unrelated shipped sentence does not.
    expect(carriesConsentQualifier(paragraphContaining('These two are set by Google, not by our own code'))).toBe(true)
    expect(carriesConsentQualifier('HubSpot holds all of this on their EU servers.')).toBe(false)
    expect(carriesConsentQualifier('Google measures how this site is used.')).toBe(false)
  })

  it('T3-15 (AC-9): the page no longer denies that a control exists', () => {
    for (const denial of NOTICE_DENIALS) {
      expect(html, `the page still denies the notice: "${denial}"`).not.toContain(denial)
    }
  })

  it('T3-15 (AC-9): the page names the control using the control own labels', () => {
    // Read out of CookieNotice, never retyped — the same technique as C3 (the
    // hostname comes from the allowlist) and D6 (the consent sentence comes from
    // demoForm). Relabel the buttons and this forces the copy to follow.
    const labels = Array.from(noticeHtml.matchAll(/<button[^>]*>([^<]+)<\/button>/g)).map((m) => m[1].trim())
    expect(labels.length, 'the notice rendered no buttons to read labels from').toBeGreaterThan(0)
    expect(labels).toEqual(['Accept', 'Reject'])
    for (const label of labels) {
      expect(html, `the page does not name the "${label}" control`).toContain(label)
    }
  })

  it('T3-17 (AC-10): the lede carries the consent qualifier', () => {
    // Anchored on the sentence Privacy.claims.test.tsx already pins for this
    // paragraph, so the anchor cannot vanish silently.
    const lede = paragraphContaining(
      'Your browser loads nothing on this site from, and sends nothing to, any other company',
    )
    expect(carriesConsentQualifier(lede), `no consent condition in the lede: ${lede}`).toBe(true)
  })

  it('PC-06 the Live chat section carries the consent qualifier', () => {
    const para = paragraphContaining(`${BLOG_ADDR} show HubSpot`)
    const chat = para.split(/(?<=[.!?])\s+/).find((x) => x.includes(`${BLOG_ADDR} show HubSpot`)) ?? ''
    for (const host of [PRODUCTION_HOSTNAMES[0], LIBRARY_ADDR, BLOG_ADDR]) {
      expect(chat, `the lede does not name ${host}`).toContain(host)
    }
    expect(carriesConsentQualifier(chat), `no consent condition in: ${chat}`).toBe(true)
  })

  it('T3-17 (AC-10): the collection-endpoint sentence carries the consent qualifier', () => {
    const endpoint = paragraphContaining('region1.google-analytics.com')
    expect(carriesConsentQualifier(endpoint), `no consent condition in: ${endpoint}`).toBe(true)
  })

  it('T3-18 (AC-11): the forbidden-substring guard is narrowed, not deleted', () => {
    expect(FORBIDDEN_WITHDRAWAL_TERMS).toEqual(['preference centre', 'preference center'])
  })

  it('T3-18 (AC-11): the narrowed guard still finds a planted hit', () => {
    // Non-vacuity, through the SAME loop the guard runs. Without this the narrowing
    // could go all the way to an empty list and the D7 row would stay green.
    const narrowed = ['preference centre', 'preference center']
    expect(firstForbiddenHit('Manage this in our preference centre at any time.', narrowed)).toBe('preference centre')
    expect(firstForbiddenHit('Open the preference center to change it.', narrowed)).toBe('preference center')
    expect(firstForbiddenHit('There is a cookie notice with Accept and Reject.', narrowed)).toBeNull()
  })
})

// Every fact below is read from the Go and TS that sends it (privacyCodeFacts.test.util.ts).
// A key table is the page's words for each code key; its keys must equal the code's, so a new
// property forces both the table and the page to follow.
// U1 names invitations and email; DEL-13-03 exempts exactly this paragraph, and the FREECHK-09-08 test pins its words.
const UNSUBSCRIBE_U1 = `Every email we send from our own templates ends with a link to unsubscribe from marketing email. That covers account emails, sign-in alerts, invitations, workspace deletion notices, blog confirmations and readiness check confirmations and results. The link opens a page on our server with one button, Unsubscribe. Opening the page changes nothing. If a link cannot carry its code, the page it opens asks you to email ${PRIVACY_CONTACT}, and we unsubscribe you.`

describe('AUTH-17-09: what goes to HubSpot and to Resend, and when', () => {
  const html = renderToStaticMarkup(createElement(Privacy))
  const plain = (s: string): string =>
    s.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  const blocks = (markup: string): string[] =>
    markup
      .split(/<\/(?:p|li)>/)
      .map((seg) => {
        const at = Math.max(seg.lastIndexOf('<p'), seg.lastIndexOf('<li'))
        return at < 0 ? '' : plain(seg.slice(at))
      })
      .filter(Boolean)
  const sentences = (text: string): string[] => text.split(/(?<=[.!?])\s+/)
  const section = (headingRe: RegExp): string => {
    const hit = html.split(/(?=<h2[ >])/).filter((part) => headingRe.test(plain(/^<h2[^>]*>([\s\S]*?)<\/h2>/.exec(part)?.[1] ?? '')))
    expect(hit.length, `expected one h2 matching ${headingRe}`).toBe(1)
    return hit[0]
  }

  const HUBSPOT_WORDS: Record<string, RegExp> = {
    firstname: /first (?:and last )?name/i,
    lastname: /last name|first and last name/i,
    email: /e-?mail/i,
    company: /company/i,
    ascomply_contact_tags: /\btags?\b/i,
  }
  const FORMS_ONLY_WORDS: Record<string, RegExp> = {
    jobtitle: /\brole\b/i,
    company_size: /taxpayer size/i,
    monthly_invoice_volume: /monthly invoice volume/i,
  }
  const RESEND_WORDS: Record<string, RegExp> = {
    email: /e-?mail/i,
    first_name: /first (?:and last )?name/i,
    last_name: /last name|first and last name/i,
  }

  it('control: the word tables carry exactly the keys the code sends', () => {
    expect(Object.keys(HUBSPOT_WORDS).sort()).toEqual(hubspotCrmKeys())
    expect(Object.keys(RESEND_WORDS).sort()).toEqual(resendContactKeys())
    const formsOnly = hubspotFormsKeys().filter((k) => !hubspotCrmKeys().includes(k))
    expect(formsOnly.length, 'the forms-only list is empty').toBeGreaterThan(0)
    expect(Object.keys(FORMS_ONLY_WORDS).sort()).toEqual(formsOnly)
    expect(crmTags()).toEqual(['registered', 'demo request', 'readiness check'])
  })

  it('the page names what HubSpot receives from a registrant and from a demo booker, and when', () => {
    const registrant = blocks(html).filter((b) => /hubspot/i.test(b) && /after you verify/i.test(b))
    expect(registrant.length, 'expected one HubSpot paragraph saying "after you verify"').toBe(1)
    for (const key of hubspotCrmKeys()) {
      expect(HUBSPOT_WORDS[key], `no page word for ${key}`).toBeDefined()
      expect(registrant[0], `the registrant paragraph does not name ${key}`).toMatch(HUBSPOT_WORDS[key])
    }
    expect(registrant[0], 'the registrant paragraph does not name the tag').toContain(`“${crmTags()[0]}”`)
    for (const [key, word] of Object.entries(FORMS_ONLY_WORDS)) {
      expect(registrant[0], `a registrant is not sent ${key}`).not.toMatch(word)
    }

    const demo = plain(section(/book a demo/i))
    for (const [key, word] of Object.entries(FORMS_ONLY_WORDS)) {
      expect(demo, `the demo list lost ${key}`).toMatch(word)
    }
    expect(demo, 'the demo section does not name the tag').toContain(`“${crmTags()[1]}”`)
    expect(demo, 'the demo section does not say when it is sent').toMatch(
      /(?:when|as soon as|once|after) you (?:submit|book|send)|on submit|when the form is (?:submitted|sent)/i,
    )
  })

  it('a registrant\'s company is the workspace name they typed, and the page says so', () => {
    expect(registrantCompanyIsWorkspaceName(), 'control: store.go no longer maps the workspace name to company').toBe(true)
    const registrant = blocks(html).filter((b) => /hubspot/i.test(b) && /after you verify/i.test(b))
    expect(registrant.length, 'control: the registrant HubSpot paragraph exists').toBe(1)
    expect(registrant[0], 'the page calls the workspace name "your company"').toMatch(/workspace name/i)
  })

  it('the registrant statements sit in an account section', () => {
    const account = plain(section(/account|regist/i))
    expect(account).toMatch(/after you verify/i)
    expect(account).toContain('Resend')
  })

  it('the page says every verified registrant is a Resend contact and only a tick makes marketing', () => {
    const resend = blocks(html).filter((b) => b.includes('Resend'))
    expect(resend.length, 'the page does not name Resend').toBeGreaterThan(0)
    const para = resend.find((b) => /\b(?:every|each)\b[^.]*\b(?:verified|registrant)/i.test(b))
    expect(para, 'no Resend paragraph says every verified registrant is a contact').toBeDefined()
    expect(para).toMatch(/product|service/i)
    const onlyTick = /\bonly\b[^;.]*\b(?:tick|ticked|ticks|box|checkbox)\b|\b(?:tick|ticked|ticks)\b[^;.]*\bonly\b/i
    expect(
      para!.split(/[;.]/).some((clause) => /\bmarketing\b/i.test(clause) && onlyTick.test(clause)),
      'no clause says only a tick makes marketing',
    ).toBe(true)
    expect(para).toMatch(/marketing/i)
    for (const key of resendContactKeys()) {
      expect(RESEND_WORDS[key], `no page word for ${key}`).toBeDefined()
      expect(para, `the Resend paragraph does not name ${key}`).toMatch(RESEND_WORDS[key])
    }
    for (const [key, word] of Object.entries(FORMS_ONLY_WORDS)) {
      expect(para, `Resend is not sent ${key}`).not.toMatch(word)
    }
    expect(para, 'Resend is not sent the company').not.toMatch(/company/i)
  })

  it('CF1: a demo booker is not promised marketing email, and Resend holds only a ticked one', () => {
    expect(resendSkipsUntickedDemoBooker(), 'worker.go no longer skips Resend for an unticked demo booker').toBe(true)
    const demo = plain(section(/book a demo/i))
      .replace(CONSENT_TEXT, '')
      .replace(MARKETING_CONSENT_TEXT, '')
    const resend = sentences(demo).filter((s) => s.includes('Resend'))
    expect(resend.length, 'the demo section does not say what reaches Resend').toBeGreaterThan(0)
    expect(
      resend.some((s) => /\b(?:unticked|not ticked|without (?:a|the) tick|leave it)\b/i.test(s) && /\b(?:not|never|neither|nor|no)\b/i.test(s)),
      'no statement that an unticked booker is not in Resend',
    ).toBe(true)
    const promise = sentences(demo).filter((s) =>
      /\b(?:you will|you'll|we will|we'll|you can expect)\b[^.]*\b(?:receive|get|hear|send|email)\b[^.]*\b(?:marketing|news|offers|newsletters?|promotions?)\b/i.test(s),
    )
    expect(promise, 'the demo section promises marketing email').toEqual([])
  })

  it('E2: the consent box adds you to no list; only the separate marketing box does, in Resend', () => {
    const demo = plain(section(/book a demo/i))
    expect(sentences(demo).some((s) => s.includes('Resend') && /\b(?:box|checkbox|tick)/i.test(s)), 'no sentence ties the tick to Resend').toBe(true)
    expect(sentences(demo).some((s) => /marketing/i.test(s) && /\b(?:box|checkbox|tick)/i.test(s)), 'no sentence names the marketing box').toBe(true)
    expect(demo, 'the consent box no longer says it adds you to no list').toMatch(/does not add you to (?:a|any) (?:marketing )?list/i)
  })

  it('E5: the page says the records in HubSpot, Resend and our own server can be deleted on request', () => {
    const write = blocks(html).find((b) => b.startsWith('Write to us'))
    expect(write, 'the "Write to us" item is gone').toBeDefined()
    for (const holder of [/hubspot/i, /resend/i, /our own (?:server|database)|our (?:server|database)|our own systems/i]) {
      expect(write, `the delete-on-request item does not name ${holder}`).toMatch(holder)
    }
    expect(write).toMatch(/delete/i)
    expect(write, 'a registrant record is not covered').toMatch(/regist/i)
  })

  const deletionSentence = (id: string): string => DELETION_SENTENCES.find((s) => s.id === id)!.text
  const writeToUsItem = (): string => {
    const at = html.indexOf('<strong>Write to us.</strong>')
    expect(at, 'the "Write to us" item is gone').toBeGreaterThan(-1)
    return html.slice(html.lastIndexOf('<li', at), html.indexOf('</li>', at))
  }

  it('DEL-10-01 W2 the Write-to-us item names Your account and Delete my account', () => {
    const write = plain(writeToUsItem())
    expect(write).toContain(APP_LABELS.page)
    expect(write).toContain(APP_LABELS.deleteAccount)
    expect(write).toContain(deletionSentence('W2'))
  })

  it('DEL-10-01 W1 email is open to everyone and names the no-access case', () => {
    const item = writeToUsItem()
    expect(plain(item)).toContain(deletionSentence('W1'))
    expect(deletionSentence('W1')).toMatch(/^Email /)
    expect(deletionSentence('W1')).toContain('That works also if you cannot sign in to an account, or never had one.')
    expect(item).toContain(`href="mailto:${PRIVACY_CONTACT}"`)
  })

  it('DEL-10-01 W1 is not a second contact address', () => {
    expect(writeToUsItem().match(/href="mailto:/g)).toHaveLength(1)
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src.split(PRIVACY_CONTACT)).toHaveLength(2)
  })

  it('DEL-10-01 the ordered list keeps four items', () => {
    const at = html.indexOf('<strong>Write to us.</strong>')
    const list = html.slice(html.lastIndexOf('<ol', at), html.indexOf('</ol>', at))
    expect(list.match(/<li[ >]/g)).toHaveLength(4)
    expect(plain(html)).toContain('None of the four stops Google Fonts')
  })

  it('DEL-10-01 W3 follows W2 and the Sentry sentence follows W3', () => {
    const write = plain(writeToUsItem())
    const order = ['W1', 'W2', 'W3'].map((id) => write.indexOf(deletionSentence(id)))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(order[0]).toBeGreaterThan(-1)
    expect(write.indexOf('a Sentry error report')).toBeGreaterThan(order[2])
  })

  const accountText = (): string => plain(section(/account|regist/i))
  const accountSentences = (): string[] => sentences(accountText())

  it('DEL-10-02 A1 the self-service route is on the page', () => {
    expect(accountText()).toContain(deletionSentence('A1'))
  })

  it('DEL-10-02 every account-section sentence is pinned in place', () => {
    const text = accountText()
    const at = ['A1', 'A2', 'A3', 'A4', 'A5', 'E1', 'A6', 'A7'].map((id) => text.indexOf(deletionSentence(id)))
    expect(at.every((i) => i > -1), `a sentence is missing: ${at}`).toBe(true)
    expect(at).toEqual([...at].sort((x, y) => x - y))
  })

  it('DEL-10-04 E1 is pinned in the account section', () => {
    const text = accountText()
    expect(text).toContain(deletionSentence('E1'))
    expect(text.indexOf(deletionSentence('E1'))).toBeGreaterThan(text.indexOf(deletionSentence('A5')))
    expect(text.indexOf(deletionSentence('E1'))).toBeLessThan(text.indexOf(deletionSentence('A6')))
  })

  it('DEL-10-02 A3 says asks for both vendors and promises no vendor outcome', () => {
    const a3 = deletionSentence('A3')
    expect(a3).toContain('asks HubSpot')
    expect(a3).toContain('asks Resend')
    const promises = accountSentences().filter((x) => /HubSpot|Resend/.test(x) && /backup|within|days|no copy|nothing remains/i.test(x))
    expect(promises).toEqual([])
  })

  it('DEL-10-02 A4 does not say the email leaves the workspace', () => {
    expect(accountSentences().length, 'the account section has no sentences').toBeGreaterThan(10)
    expect(accountSentences().filter((x) => /email address does not stay|no email/i.test(x))).toEqual([])
  })

  it('DEL-10-02 A5 the labels in the workspace path are the app', () => {
    const a5 = deletionSentence('A5')
    for (const label of [APP_LABELS.settings, APP_LABELS.workspaceTab, APP_LABELS.deleteWorkspace]) expect(a5).toContain(label)
    expect({ settings: APP_LABELS.settings, workspaceTab: APP_LABELS.workspaceTab, deleteWorkspace: APP_LABELS.deleteWorkspace }).toEqual({
      settings: appLabels().settings,
      workspaceTab: appLabels().workspaceTab,
      deleteWorkspace: appLabels().deleteWorkspace,
    })
  })

  it('DEL-10-02 A7 a sole active member deletes the workspace, not at once', () => {
    expect(onlyActiveMemberDeletesWorkspace()).toBe(true)
    expect(deletionSentence('A7')).toContain('not at once')
    const bad = accountSentences().filter((x) => /only active member|last member/i.test(x) && /at once/i.test(x.replace(/not at once/gi, '')))
    expect(bad).toEqual([])
  })

  it('DEL-10-02 the rendered account section mentions the export iff the export is merged', () => {
    expect(accountSentences().length, 'the account section has no sentences').toBeGreaterThan(10)
    expect(/\bexport/i.test(accountText())).toBe(workspaceExportIsMerged())
  })

  it('DEL-10-02 the page names no data-protection law', () => {
    // The demo consent sentence quotes "compliance specialist", so the broad word is checked on the account section only.
    expect(plain(html)).not.toMatch(/NDPA|GDPR/)
    expect(accountText()).not.toMatch(/NDPA|GDPR|complian/)
  })

  it('DEL-10-02 the account section is still the only h2 the account-or-regist regex finds', () => {
    const h2s = Array.from(html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g), (m) => plain(m[1]))
    expect(h2s.filter((t) => /account|regist/i.test(t))).toHaveLength(1)
  })

  const retentionText = (): string => plain(section(/^How long deleted data lasts$/))
  const retentionParagraphs = (): string[] => {
    const at = html.indexOf('>How long deleted data lasts</h2>')
    const end = html.indexOf('<h2', at + 1)
    return Array.from(html.slice(at, end).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g), (m) => plain(m[1]))
  }
  const h2Texts = (): string[] => Array.from(html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g), (m) => plain(m[1]))

  it('DEL-10-03 the retention section sits between How long it is kept and What it is not used for', () => {
    const h2s = h2Texts()
    const at = ['How long it is kept', 'How long deleted data lasts', 'What it is not used for'].map((t) => h2s.indexOf(t))
    expect(at.every((i) => i > -1), `an h2 is missing: ${at}`).toBe(true)
    expect(at[1]).toBe(at[0] + 1)
    expect(at[2]).toBe(at[1] + 1)
    expect(h2s.filter((t) => t === 'How long deleted data lasts')).toHaveLength(1)
  })

  it('DEL-10-03 the new h2 is not found by the account-or-regist regex', () => {
    expect('How long deleted data lasts').not.toMatch(/account|regist/i)
    expect(h2Texts().filter((t) => /account|regist/i.test(t))).toHaveLength(1)
  })

  it('DEL-10-03 R1..R5 and R7 are pinned in place', () => {
    const text = retentionText()
    const at = ['R1', 'R2', 'R3', 'R4', 'R5', 'R7'].map((id) => text.indexOf(deletionSentence(id)))
    expect(at.every((i) => i > -1), `a sentence is missing: ${at}`).toBe(true)
    expect(at).toEqual([...at].sort((x, y) => x - y))
  })

  it('DEL-13-03 no paragraph of the page says an invitation keeps an email address', () => {
    const paras = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g), (m) => plain(m[1]))
    expect(paras.length).toBeGreaterThan(10)
    const p5 = ACCOUNT_RECORD_SENTENCES.find((x) => x.id === 'P5')!.text
    expect(paras.filter((t) => t !== p5 && t !== UNSUBSCRIBE_U1 && /invitation/i.test(t) && /email/i.test(t))).toEqual([])
  })

  it('DEL-10-03 R1 promises no completeness', () => {
    const r1 = retentionParagraphs()[0]
    expect(r1).toBe(deletionSentence('R1'))
    expect(r1).toContain('main copies')
    expect(r1).not.toMatch(/\b(each|every|all)\b/i)
  })

  it('DEL-10-03 R5 sets no retention period', () => {
    const r5 = retentionParagraphs().find((p) => p.startsWith('Sign-in record'))!
    expect(r5).toBe(deletionSentence('R5'))
    expect(r5).toContain('We have set no time')
    expect(r5).not.toMatch(/\d/)
  })

  it('C14: the page says the marketing sentence is stored with its time', () => {
    const quoted = blocks(html).filter((b) => b.includes(MARKETING_CONSENT_TEXT))
    expect(quoted.length, 'the page does not quote the marketing sentence').toBeGreaterThan(0)
    expect(quoted.length, 'the page quotes the marketing sentence for demo bookers and for registrants').toBeGreaterThanOrEqual(2)
    for (const b of quoted) expect(b, 'a quoted marketing sentence is not said to be stored with its time').toMatch(/stored|record/i)
    for (const b of quoted) expect(b.replace(MARKETING_CONSENT_TEXT, ''), 'a quoted marketing sentence is not said to be stored with its time').toMatch(/\btime\b|\bwhen you\b/i)
  })

  it('Resend already has a registrant\'s address at sign-up, so the page does not say nothing reaches Resend before verification', () => {
    expect(authSmtpHost(), 'control: the verification email no longer goes through Resend').toMatch(/resend\.com$/)
    const account = sentences(plain(section(/account|regist/i)))
    expect(account.length, 'control: the account section is empty').toBeGreaterThan(0)
    expect(
      account.filter((s) => /\b(?:nothing|no)\b[^.]*\bResend\b[^.]*\b(?:until|before)\b/i.test(s) && !/\b(?:else|other|more|apart|except|besides)\b/i.test(s)),
      'the page says nothing reaches Resend before verification; GoTrue mails the address through Resend at sign-up',
    ).toEqual([])
    expect(
      account.some((s) => /Resend/.test(s) && /verification|confirmation/i.test(s)),
      'no sentence says Resend delivers the verification email',
    ).toBe(true)
  })

  it('the server send to HubSpot follows the form and is queued, so the page does not say it happens at the same moment', () => {
    expect(demoPostsToOurServerAfterHubSpot(), 'control: DemoLeadForm no longer posts to HubSpot first').toBe(true)
    expect(deliveryIsQueued(), 'control: the delivery is no longer queued').toBe(true)
    const server = sentences(plain(section(/book a demo/i))).filter((s) => /our own server\b[^.]*\bHubSpot/i.test(s))
    expect(server.length, 'the demo section does not say what our server passes to HubSpot').toBeGreaterThan(0)
    expect(
      server.filter((s) => /same (?:moment|time)|at once|immediately|instantly|simultaneous/i.test(s)),
      'the page says the server send happens at the same moment',
    ).toEqual([])
  })

  it('no sentence says the marketing box is stored with the time you ticked it; the server stamps the submission', () => {
    expect(clientsSendConsentTime(), 'control: a client now sends its own consent time').toBe(false)
    expect(gatewayStampsRegisterConsentTime(), 'control: the gateway no longer stamps the consent time').toBe(true)
    const stored = blocks(html).filter((b) => b.includes(MARKETING_CONSENT_TEXT))
    expect(stored.length, 'control: the page quotes the marketing sentence').toBeGreaterThan(0)
    expect(stored.filter((b) => /time you ticked/i.test(b)), 'the page claims the time you ticked it').toEqual([])
    expect(stored.every((b) => /time you (?:submitted|sent|registered|signed up|booked)|when you (?:submitted|sent|registered|signed up|booked)/i.test(b))).toBe(true)
  })

  it('"HubSpot holds all of this" does not follow a paragraph about what Resend or our own server holds', () => {
    const paras = blocks(section(/book a demo/i))
    const at = paras.findIndex((b) => /EU servers/.test(b))
    expect(at, 'the EU-servers paragraph is gone').toBeGreaterThan(-1)
    expect(paras[at], 'the EU paragraph names HubSpot').toMatch(/HubSpot/)
    const before = paras.slice(0, at)
    expect(before.some((b) => b.includes('Resend')), 'control: a Resend paragraph precedes the EU paragraph').toBe(true)
    expect(before.some((b) => /our own server/.test(b)), 'control: an own-server paragraph precedes the EU paragraph').toBe(true)
    expect(paras[at], '"all of this" reaches the Resend and own-server paragraphs above it').not.toMatch(/\b(?:all of )?this\b/i)
  })
})

describe('the Library shares the landing\'s choice', () => {
  const html = renderToStaticMarkup(createElement(Privacy))
  const LANDING_ANALYTICS = readFileSync(join(SRC_DIR, '..', 'analytics.ts'), 'utf8')

  const text = (markup: string) =>
    markup
      .replace(/<[^>]+>/g, '')
      .replace(/&#x27;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim()

  const LIB_HEADING = '>The Feature Library</h2>'
  const libraryParagraphs = (): string[] => {
    const at = html.indexOf(LIB_HEADING)
    const end = html.indexOf('<h2', at)
    return Array.from(html.slice(at, end).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)).map((m) => text(m[1]))
  }

  // Pending PM approval of this copy.
  const LIBRARY_SECTION = [
    `Our Feature Library at ${LIBRARY_ADDR} follows this policy too. One analytics choice covers this site and the Library: whatever you choose on either applies to both, and the other does not ask you again. Cookie choices, at the foot of this site's pages and in the Library's sidebar menu, brings the notice back on either, and a change made there applies to both.`,
    `If you allow analytics there, Google Analytics measures the Library in the same way and under the same property. Google also receives each Library page you view, when you choose Book the Demo, when you start the tour, and when you choose Open in Platform, with the feature or group it was for. The Library shares the _ga cookies with this site, so Google can tell that a visit to both came from the same browser. Choosing Reject on either site deletes those shared _ga cookies. If analytics was running, though, Google's script is still loaded into any of our pages you have open, and until you reload them it can send measurements of its own and re-create those cookies.`,
    "If you have allowed analytics, the Library shows HubSpot's live chat, which loads only after you choose Accept, sends HubSpot, about its own pages, what is described under Live chat below, and is removed, with HubSpot's cookies, when you choose Reject on any of our sites. The Library is typeset in the same Google fonts. When a Library page fails, your browser sends Sentry a report as described below; the Library does not send Sentry how long its pages take to load.",
  ]

  const LANDING_FOOT = "at the foot of this site's pages"
  const MISPLACED = /\bfoot\b|\bfooter\b|Book the Demo|\bsidebar\b(?! menu)/i
  const controlSentence = (paragraphs: string[]): string => {
    const found = paragraphs.flatMap((p) => p.split(/(?<=\.)\s+/)).filter((s) => s.includes('Cookie choices'))
    expect(found, 'exactly one sentence names Cookie choices').toHaveLength(1)
    return found[0]
  }
  const withoutLandingFoot = (sentence: string): string => {
    expect(sentence, `the landing clause "${LANDING_FOOT}" is present`).toContain(LANDING_FOOT)
    return sentence.replace(LANDING_FOOT, '')
  }

  it('PL-11 Library control is in the sidebar menu, not at the foot', () => {
    const rest = withoutLandingFoot(controlSentence(libraryParagraphs()))
    expect(rest).toMatch(/in the Library's sidebar menu/)
    expect(rest, `outside the clause "${LANDING_FOOT}" the Library control is not at the foot`).not.toMatch(MISPLACED)
  })

  it('PL-01 the active-on sentence names all four hosts from the lists', () => {
    const para = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g))
      .map((m) => text(m[1]))
      .find((t) => t.includes('and nowhere else'))
    expect(para, 'the active-on paragraph is gone').toBeDefined()
    expect(para).toContain(PRODUCTION_HOSTNAMES[0])
    expect(para).toContain(LIBRARY_ADDR)
    expect(para).toContain(BLOG_ADDR)
    expect(para).toContain(APP_HOSTNAMES[0])
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*APP_HOSTNAMES[^}]*\}\s*from\s*['"]\.\.\/hubspot['"]/)
    expect(src).not.toContain('app.ascomply.com')
    expect(src).toMatch(/import\s*\{[^}]*LIBRARY_BASE[^}]*\}\s*from\s*['"]\.\.\/sitePaths['"]/)
    expect(src).toMatch(/import\s*\{[^}]*BLOG_BASE[^}]*\}\s*from\s*['"]\.\.\/sitePaths['"]/)
    expect(src).not.toContain('library.ascomply.com')
    expect(src).not.toContain('blog.ascomply.com')
  })

  it('PL-03 the Library and Blog sections name the www paths', () => {
    expect(LIBRARY_ADDR).toBe('www.ascomply.com/library')
    expect(BLOG_ADDR).toBe('www.ascomply.com/blog')
    expect(libraryParagraphs()[0]).toMatch(/^Our Feature Library at www\.ascomply\.com\/library /)
    expect(text(html)).toContain('Our Blog at www.ascomply.com/blog follows this policy too')
  })

  it('PL-02 one Library section, between what it is not used for and Google Fonts', () => {
    expect(html.split(LIB_HEADING).length - 1, 'exactly one Library heading').toBe(1)
    const at = html.indexOf(LIB_HEADING)
    expect(at).toBeGreaterThan(html.indexOf('>What it is not used for</h2>'))
    expect(at).toBeLessThan(html.indexOf('>Google Fonts</h2>'))
    expect(libraryParagraphs()).toEqual(LIBRARY_SECTION)
  })

  it('PL-03 every library sender has its words on the page', () => {
    const senders = Array.from(
      LANDING_ANALYTICS.matchAll(/export function (trackLibrary\w+|trackTourStart|trackOpenInPlatform)\([^)]*\)[^{]*\{\s*send\('(\w+)'/g),
    ).map((m) => [m[1], m[2]] as const)
    const WORDS: Record<string, string> = {
      page_view: 'each Library page you view',
      demo_open: 'Book the Demo',
      tour_start: 'start the tour',
      open_in_platform: 'Open in Platform',
    }
    expect(senders.map(([, e]) => e).sort(), 'control: the four library events').toEqual(Object.keys(WORDS).sort())
    const section = libraryParagraphs().join(' ')
    for (const [fn, event] of senders) {
      expect(WORDS[event], `${fn} sends ${event}, which has no page words`).toBeDefined()
      expect(section, `${event} (${fn}) is not described in the Library section`).toContain(WORDS[event])
    }
  })

  it('PL-04 the attached-details sentence covers every parameter key', () => {
    const keys = new Set(Array.from(LANDING_ANALYTICS.matchAll(/send\('\w+', \{ (\w+):/g)).map((m) => m[1]))
    const target = LANDING_ANALYTICS.match(/trackOpenInPlatform\(target: ([^)]*)\)/)?.[1] ?? ''
    for (const m of target.matchAll(/(\w+): string/g)) keys.add(m[1])
    expect([...keys].sort()).toEqual(['cta_location', 'feature_id', 'form_name', 'group_id', 'page_location', 'percent_scrolled'])
    expect(text(html)).toContain('which feature or group you opened')
  })

  it('C-LAND07: the receives list names the sign-up and the validated invoice', () => {
    const lis = Array.from(html.slice(html.indexOf('>What Google receives</h2>')).split('</ul>')[0].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)).map((m) => text(m[1]))
    expect(lis).toContain('that you sent the form to create an account')
    expect(lis).toContain('each time an invoice is validated in the signed-in product')
  })

  it('C-LAND08: the receives list names the confirmed email, the workspace and the added client', () => {
    const lis = Array.from(html.slice(html.indexOf('>What Google receives</h2>')).split('</ul>')[0].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)).map((m) => text(m[1]))
    const at = lis.indexOf('that you sent the form to create an account')
    expect(lis[at + 1]).toBe('that you confirmed your email address')
    expect(lis[at + 2]).toBe('that you created a workspace in the signed-in product')
    expect(lis[at + 3]).toBe('each time a client, or your own company, is added in the signed-in product')
  })

  it('C-LAND07: the never-receives paragraph says the app sends only the kind of page', () => {
    const at = html.indexOf('>What Google never receives</h2>')
    const para = text(html.slice(at, html.indexOf('</p>', at)))
    expect(para).toContain('In the signed-in product we send only the kind of page you open, never an invoice number or a search you typed.')
  })

  it('PL-05 the section states the one choice, the reopen on either site and the shared deletion', () => {
    const section = libraryParagraphs().join(' ')
    for (const needle of [
      'One analytics choice covers this site and the Library',
      'whatever you choose on either applies to both',
      'Cookie choices',
      'a change made there applies to both',
      'Choosing Reject on either site deletes those shared _ga cookies',
      'the Library shows HubSpot',
      "is removed, with HubSpot's cookies, when you choose Reject on any of our sites",
      'The Library is typeset in the same Google fonts',
      'does not send Sentry how long',
    ]) {
      expect(section, `missing "${needle}"`).toContain(needle)
    }
    expect(section).not.toContain('sends HubSpot nothing')
    expect(section).not.toContain('ascomply.com as a whole')
    expect(section).not.toContain('either address')
  })

  it('PS-01 no sentence keeps the old separation or the old storage claims', () => {
    const page = text(html)
    expect(page.length, 'the page rendered no text').toBeGreaterThan(5000)
    expect(page, 'control: a shipped sentence is found by the same scan').toContain('Google Analytics sets two cookies on your device')
    for (const old of [
      'asks for your analytics choice itself',
      'keeps the answer for each address apart',
      'does not carry to the other',
      'are set for library.ascomply.com only',
      'Our own code sets no cookies at all',
      'though not as a cookie',
      'never sends anywhere',
    ]) {
      expect(page, `the page still says "${old}"`).not.toContain(old)
    }
  })

  it('PS-02 the record paragraph names the shared cookie from the constant', () => {
    const paras = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g))
      .map((m) => text(m[1]))
      .filter((t) => t.includes('asc_consent'))
    expect(paras.length, 'exactly one paragraph names asc_consent').toBe(1)
    for (const needle of [
      'cookie of our own named asc_consent',
      `It is set for ${SHARED_COOKIE_DOMAIN}`,
      'our servers do not read it',
    ]) {
      expect(paras[0], `missing "${needle}"`).toContain(needle)
    }
  })

  it('the asc_consent paragraph names this site, the Library, the Blog and the app host from the constants', () => {
    const para = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g))
      .map((m) => text(m[1]))
      .find((t) => t.includes('asc_consent'))
    expect(para).toContain(`so this site, our Feature Library at ${LIBRARY_ADDR}, our Blog at ${BLOG_ADDR} and the signed-in product at ${APP_HOSTNAMES[0]} read the same answer`)
  })

  // Pending the user's copy sign-off.
  const BLOG_HEADING = '>The Blog and its newsletter</h2>'
  const BLOG_SECTION = [
    `Our Blog at ${BLOG_ADDR} follows this policy too. One analytics choice covers this site, the Feature Library and the Blog: whatever you choose on any of them applies to all three. Cookie choices, at the foot of this site's pages and in the Library's and the Blog's sidebar menu, brings the notice back, and a change made there applies to all three. If you allow analytics, Google Analytics measures the Blog in the same way and under the same property, and Google receives each Blog page you view and when you choose Book the Demo. The Blog shares the _ga cookies with this site and the Library. Choosing Reject on any of them deletes those shared _ga cookies. If analytics was running, though, Google's script is still loaded into any of our pages you have open, and until you reload them it can send measurements of its own and re-create those cookies. The Blog is typeset in the same Google fonts. When a Blog page fails, your browser sends Sentry a report as described below.`,
    BLOG_CHAT_PARAGRAPH,
    'The Blog has a newsletter sign-up. You give us your work email address, the topics you want and how often you want to hear from us. Nothing is kept for good until you confirm. We first hold your request on our own server with a one-time link, and we send the link to your address in a confirmation email. Resend, the service we use to send email, receives your address to deliver that email. A request you do not confirm within 48 hours expires, and its link stops working.',
    'When you click the link, we store your email address, your topics, how often you want to hear from us and the time you confirmed, on our own server. We also add you to our Blog list in Resend, with the same three details. Nothing from the newsletter goes to HubSpot. We send the newsletter by hand, and we follow the frequency you chose.',
    `To change your topics or how often you hear from us, sign up again with the new choices. Every newsletter email we send you carries a one-click unsubscribe link from Resend. To have your details deleted from our server and from Resend, email ${PRIVACY_CONTACT} and we will act on it.`,
  ]
  const blogParagraphs = (): string[] => {
    const at = html.indexOf(BLOG_HEADING)
    const end = html.indexOf('<h2', at)
    return Array.from(html.slice(at, end).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)).map((m) => text(m[1]))
  }

  it('PB-01 one Blog section between the Library section and Google Fonts', () => {
    expect(html.split(BLOG_HEADING).length - 1, 'exactly one Blog heading').toBe(1)
    const at = html.indexOf(BLOG_HEADING)
    expect(at).toBeGreaterThan(html.indexOf(LIB_HEADING))
    expect(at).toBeLessThan(html.indexOf('>Google Fonts</h2>'))
  })

  it('PB-02 the Blog section copy is pinned', () => {
    expect(blogParagraphs()).toEqual(BLOG_SECTION)
  })

  it('PB-09 every blog sender has its words on the page', () => {
    const senders = Array.from(LANDING_ANALYTICS.matchAll(/export function (trackBlog\w+)\([^)]*\)[^{]*\{\s*send\('(\w+)'/g)).map(
      (m) => [m[1], m[2]] as const,
    )
    const WORDS: Record<string, string> = { page_view: 'each Blog page you view', demo_open: 'Book the Demo' }
    expect(senders.map(([, e]) => e).sort(), 'control: the two blog events').toEqual(Object.keys(WORDS).sort())
    const section = blogParagraphs().join(' ')
    for (const [fn, event] of senders) {
      expect(section, `${event} (${fn}) is not described in the Blog section`).toContain(WORDS[event])
    }
  })

  it('PB-08 the Cookie choices control is named', () => {
    const sentence = controlSentence(blogParagraphs())
    expect(sentence).toContain("Cookie choices, at the foot of this site's pages and in the Library's and the Blog's sidebar menu, brings the notice back")
    expect(withoutLandingFoot(sentence)).toMatch(/in the Library's and the Blog's sidebar menu/)
    expect(withoutLandingFoot(sentence)).not.toMatch(MISPLACED)
  })

  it('PL-08 no sentence still scopes analytics to the landing alone', () => {
    expect(text(html)).not.toContain('It runs on this public site only.')
    const cookies = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g))
      .map((m) => text(m[1]))
      .find((t) => t.includes('These two are set by Google, not by our own code'))
    expect(cookies).toContain('until then your cookie list for this site holds neither of them')
    const body = text(html)
    expect(body).toContain('to measure how people use this marketing site, our Feature Library, our Blog and the signed-in ASComply product')
    expect(body).toContain('on our public Feature Library and on our public Blog. The signed-in ASComply product')
    expect(body).not.toContain('on our public Blog only.')
  })

  it('PL-09 the page quotes the app notice from the shared constant', () => {
    const para = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g))
      .map((m) => text(m[1]))
      .find((t) => t.startsWith('The cookie notice in the signed-in product reads: '))
    expect(para).toBe(`The cookie notice in the signed-in product reads: ${APP_NOTICE_BODY}`)
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*APP_NOTICE_BODY[^}]*\}\s*from\s*['"]\.\/CookieNotice['"]/)
    expect(src).not.toContain('to see how people use the product')
  })

  it('PL-10 the preview sentence names the three gated sites', () => {
    const body = text(html)
    expect(body).toContain('Our preview and test builds of this site, the Library and the Blog run the same code')
    expect(body).not.toContain('Our preview and test builds run the same code')
  })
})

describe('AUDIT-13-08: sign-in records on the page', () => {
  const html = renderToStaticMarkup(createElement(Privacy))
  const paras = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g), (m) =>
    m[1].replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim(),
  )

  it('privacyAccountRecordsStayUntilWorkspaceDeleted', () => {
    const [p1, p2, p3, p4, p5] = ACCOUNT_RECORD_SENTENCES.map((x) => x.text)
    const at = paras.indexOf(p1)
    expect(at).toBeGreaterThan(-1)
    expect(paras.slice(at, at + 5)).toEqual([p1, p2, p3, p4, p5])
    expect(p3).toContain('until the workspace is deleted')
    expect(paras.slice(at, at + 5).join(' ')).not.toMatch(/six years/i)
    const hits = auditLogDeletes()
    expect(hits).toHaveLength(1)
    expect(hits[0][0]).toBe('20261026120001_purge_tenant.sql')
    expect(hits[0][1]).toContain('tenant_id')
    expect(hits[0][1]).not.toMatch(/interval/i)
  })
})

describe('FREECHK-03-08: the readiness check section', () => {
  const html = renderToStaticMarkup(createElement(Privacy))
  const text = (): string => {
    const part = html.split(/(?=<h2[ >])/).find((p) => p.startsWith('<h2') && p.includes('If you run the readiness check</h2>'))
    expect(part, 'the readiness check h2').toBeDefined()
    return part!.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
  }
  const goStore = (returning: string, intake: string) =>
    `const mergeSQL = \`\nINSERT INTO contacts\nRETURNING email, ${returning},\n  version\`\n\nfunc (s *Store) ReadinessCheckTx(ctx context.Context, tx pgx.Tx, email, consentText string) error {\n\treturn s.mergeTx(ctx, tx, intake{email: email, readiness: true, ${intake}})\n}\n`
  const goPress = (arg: string) =>
    `func (s *Store) Confirm(ctx context.Context, token, consentText string) error {\n\tif fresh {\n\t\tif err := s.Contacts.ReadinessCheckTx(ctx, tx, h.Email, ${arg}); err != nil {\n\t\t\treturn err\n\t\t}\n\t}\n\treturn nil\n}\n`
  const TERM = 'resend_delivered_at IS NULL AND (registered_at IS NOT NULL OR marketing_consented_at IS NOT NULL)'
  const TICK = 'consentText: consentText'

  it('FREECHK-03: the check section names the AI host and vendors from code', () => {
    const t = text()
    expect(t).toContain(AI_PROVIDER_HOST)
    for (const v of aiModelVendors()) expect(t.toLowerCase()).toContain(v)
  })

  it('FREECHK-03: the summary sentence lists the table columns', () => {
    const cols = readinessCheckColumns()
    expect(cols).toHaveLength(6)
    const words: Record<string, string> = {
      email: 'email address',
      file_type: 'file type',
      row_count: 'number of rows',
      failed_rule_ids: 'failed rules',
      created_at: 'time',
    }
    expect(cols.filter((c) => c !== 'id').sort()).toEqual(Object.keys(words).sort())
    const kept = /What we keep about a confirmed check is a summary:([^.]*)\./.exec(text())?.[1]
    expect(kept, 'the summary sentence').toBeDefined()
    for (const c of cols.filter((c) => c !== 'id')) expect(kept).toContain(words[c])
  })

  it('FREECHK-03: the section says the file and the IP are not kept', () => {
    expect(text()).toContain('keeps no copy')
    expect(text()).toContain('not your IP address')
  })

  it('FREECHK-03: the mail sentence quotes the sender address from code', () => {
    const t = text()
    expect(t).toContain(accountmailFrom())
    expect(t).toContain('amounts')
    expect(t).toContain('buyer')
  })

  it('FREECHK-03: the section names the readiness check tag', () => {
    expect(text()).toContain(`\u201c${crmTags()[2]}\u201d`)
    expect(text()).toContain('deal')
  })

  it('FREECHK-06: the marketing sentence follows the store', () => {
    expect(readinessConsentIsMarketing()).toBe(true)
    const t = text()
    expect(t).toContain(
      `We record the sentence you ticked, word for word: \u201c${READINESS_CONSENT_TEXT}\u201d Ticking the box also adds you to our marketing email in Resend. You can unsubscribe from any email.`,
    )
    expect(t).not.toContain('It adds you to no marketing list')
    expect(readinessConsentIsMarketing(goStore(TERM, TICK), goPress('consentText')), 'control: a passing source').toBe(true)
    expect(readinessConsentIsMarketing(goStore('resend_delivered_at IS NULL AND (registered_at IS NOT NULL OR (demo_requested_at IS NOT NULL AND marketing_consented_at IS NOT NULL))', TICK), goPress('consentText')), 'RETURNING term reverted').toBe(false)
    expect(readinessConsentIsMarketing(goStore(TERM, 'readinessConsentText: consentText'), goPress('consentText')), 'readinessConsentText set').toBe(false)
    expect(readinessConsentIsMarketing(goStore(TERM, `${TICK}, readinessConsentText: consentText`), goPress('consentText')), 'both set').toBe(false)
    expect(readinessConsentIsMarketing(goStore(TERM, 'consentText: ""'), goPress('consentText')), 'consentText not passed').toBe(false)
    const elsewhere = goStore('resend_delivered_at IS NULL', TICK) + `// ${TERM}\nvar other = "${TERM}"\n`
    expect(readinessConsentIsMarketing(elsewhere, goPress('consentText')), 'the term outside mergeSQL does not count').toBe(false)
    expect(readinessConsentIsMarketing(goStore(TERM, TICK), goPress('""')), 'the press drops the ticked text').toBe(false)
    expect(readinessConsentIsMarketing(goStore(TERM, TICK), goPress('""').replace('fresh {', 'fresh {\n// s.Contacts.ReadinessCheckTx(ctx, tx, h.Email, consentText)')), 'a commented call does not count').toBe(false)
  })

  it('FREECHK-06: the demo and registration sections name the check as a route to Resend', () => {
    expect(readinessConsentIsMarketing()).toBe(true)
    const t = html.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
    expect(t).toContain('A ticked marketing box, or a confirmed readiness check with the same email address, sends your email address and your first and last name to Resend.')
    expect(t).toContain(
      'Only a ticked marketing box, or the ticked box of a confirmed readiness check with the same email address, makes you eligible for marketing email; with neither box ticked, Resend holds you for product and service email only.',
    )
    expect(t).not.toContain('Leave it unticked and Resend never receives them.')
    expect(t).not.toContain('with the box unticked, Resend holds you')
  })

  it('FREECHK-06: the unsubscribe sentence follows the contacts rule', () => {
    expect(ruleMarketingBroadcastCarriesUnsubscribe()).toBe(true)
    expect(text()).toContain('You can unsubscribe from any email.')
  })

  it('FREECHK-03: the erasure sentence follows erase.go', () => {
    expect(eraseDeletesReadinessChecks()).toBe(true)
    expect(text()).toContain('are deleted when an ASComply account with that address is deleted')
    expect(eraseDeletesReadinessChecks('func (w *EraseWorker) sweep(ctx context.Context) {\n\tDELETE FROM blog_subscribers WHERE email = $1\n}\n')).toBe(false)
  })

  it('SECAUD-20-07: the section states the confirm step and the hold', () => {
    const t = text()
    const hours = `${readinessHeldHours()} hours`
    expect(readinessLinkWorksOnce()).toBe(true)
    expect(readinessContactOnlyAtThePress()).toBe(true)
    expect(READINESS_CONFIRM_HOURS).toBe(readinessHeldHours())
    expect(t).toContain(`We first email the address a link that works once and expires in ${hours}. The results email goes only after the link is pressed, from ${READINESS_MAIL_FROM} through Resend.`)
    expect(t).toContain('Until you confirm your address, we keep your email address and the results on our own server, not the file; we delete them when you confirm, or within an hour after the link expires.')
    expect(t).toContain('Only after you confirm does your email address become a HubSpot contact tagged')
    expect(t).not.toContain('We do not check the address first')
    expect(readinessConfirmMailHours()).toBe(readinessHeldHours())
  })

  it('SECAUD-20-07: the summary is kept only after confirmation and the erase names the waiting results', () => {
    const t = text()
    expect(t).toContain('What we keep about a confirmed check is a summary')
    expect(t).not.toContain('What we keep about a check is a summary')
    expect(eraseDeletesHeldChecks()).toBe(true)
    expect(t).toContain('The summary rows, and any results still waiting for confirmation, are deleted when an ASComply account with that address is deleted')
    const moved = readSource('internal/notifications/erase.go').replace(/\n\s*del\{sql: `DELETE FROM readiness_check_requests WHERE email = \$1`[^\n]*/, '')
    expect(eraseDeletesHeldChecks(moved), 'row deleted').toBe(false)
    const outside = moved.replace('deletes := []del{', 'deletes := []del{\n\t\t{sql: `DELETE FROM readiness_check_requests WHERE email = $1`},')
    expect(eraseDeletesHeldChecks(outside), 'row moved out of the superseded block').toBe(false)
  })

  it('SECAUD-20-07: the demo and registrant paragraphs name a confirmed check', () => {
    const all = html.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
    expect(all.match(/a confirmed readiness check/g)?.length).toBeGreaterThanOrEqual(2)
    expect(all).toContain('readiness check confirmations')
  })

  it('FREECHK-03: the hash sentence follows the throttle', () => {
    expect(ipCountIsHashed()).toBe(true)
    expect(text()).toContain('we keep a hash of your network')
    expect(ipCountIsHashed('func (t *SignInThrottle) hashKey(email string) []byte {\n\treturn []byte(email)\n}\n')).toBe(false)
  })
})

describe('FREECHK-09-08: the unsubscribe section', () => {
  const html = renderToStaticMarkup(createElement(Privacy))
  const clean = (part: string): string => part.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim()
  const section = (): string => {
    const part = html.split(/(?=<h2[ >])/).find((p) => p.startsWith('<h2') && p.includes('>Unsubscribing from marketing email</h2>'))
    expect(part, 'the unsubscribe h2').toBeDefined()
    return Array.from(part!.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g), (m) => clean(m[1])).join(' ')
  }

  it('the page says every template mail has an unsubscribe link and what it stops', () => {
    expect(section()).toBe(
      [
        UNSUBSCRIBE_U1,
        'Pressing the button stops all marketing email to that address. We record the unsubscribe on our own server. When Resend holds the address as a contact, we also opt it out of our marketing email there. While we hold that record, no later form, demo request or readiness check opts the address back in.',
        'You will still get email about your account and your own requests, such as password resets, sign-in alerts and readiness check results. The blog newsletter has its own unsubscribe link.',
        'To make each link work, we keep a random code on our own server for each address we email and for each address entered in the create-an-account form. We delete that record when an ASComply account with that address is deleted, unless another account still holds the address or the account was deleted because nobody confirmed the address.',
      ].join(' '),
    )
    const readiness = clean(html.split(/(?=<h2[ >])/).find((p) => p.includes('If you run the readiness check</h2>'))!)
    expect(readiness).toContain(
      `We record the sentence you ticked, word for word: \u201c${READINESS_CONSENT_TEXT}\u201d Ticking the box also adds you to our marketing email in Resend. You can unsubscribe from any email.`,
    )
    const h2s = Array.from(html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g), (m) => m[1])
    expect(h2s.indexOf('Unsubscribing from marketing email')).toBe(h2s.indexOf('If you run the readiness check') + 1)
  })

  it('the unsubscribe sentences are backed by code', () => {
    expect(everyMailCarriesTheUnsubscribeFooter()).toBe(true)
    expect(unsubscribeOptsOutOfMarketingOnly()).toBe(true)
    expect(optInSkipsAnUnsubscribedAddress()).toBe(true)
    expect(eraseDeletesMailUnsubscribes()).toBe(true)
    expect(signupKeepsAnUnsubscribeCode()).toBe(true)
  })

  it('the unsubscribe page names the privacy contact', () => {
    expect(unsubscribePageContact()).toBe(PRIVACY_CONTACT)
  })

  it('the unsubscribe section promises no preference centre', () => {
    expect(section()).not.toMatch(/preference|toggle|choose which/i)
  })
})
