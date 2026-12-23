// Adversarial coverage for LAND-04-02, added at QA after a mutation sweep of
// Privacy.render.test.tsx: deleting whole ledger claims from the page (C2, C6,
// C9, C13/E1, C16, C17), dropping a withdrawal qualification, retyping the
// hostname, or letting the rendered measure diverge from data-prose-max all
// left that file green.
//
// Needles are apostrophe-, ampersand- and quote-free: SSR escapes ASCII ' to
// &#x27; (Privacy.render.test.tsx header).
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { AI_PROVIDER_HOST, APP_LABELS, BACKUP_DAYS, DELETED_MARK, DELETION_GRACE_DAYS, EXPORT_LABELS, FILE_RECOVERY_DAYS, HOSTING_REGION, PRIVACY_CONTACT, PROSE_MAX_WIDTH, Privacy, READINESS_CONFIRM_HOURS, STAFF_PURGE_WAIT_HOURS, UNCONFIRMED_DAYS } from './Privacy'
import { Footer } from './Footer'
import { MARKETING_CONSENT_TEXT } from './MarketingConsent'
import { PRODUCT_EMAIL_NOTICE } from './RegisterModal'
import { sentryOptions } from '@invoice-os/monitoring'
import { CHAT_SCRIPT_HOST, HUBSPOT_CHAT_DOMAINS, HUBSPOT_COOKIE_NAMES } from '../hubspotChat'
import { APP_HOSTNAMES, PRODUCTION_HOSTNAMES } from '../hubspot'
import { BLOG_BASE, LIBRARY_BASE } from '../sitePaths'
import {
  ACCOUNT_RECORD_SENTENCES,
  accountEventNames,
  accountEventsRecorded,
  adminFollowsTheRole,
  auditLogGoDeletes,
  gatewaySource,
  staffSearchReadsAccountRows,
  accountEventPayloadKeys,
  accountRowsAreSelfOnly,
  createdAcceptedDetailIsAdminOrSelf,
  createdAcceptedDetailKeys,
  auditLogDeletes,
  eraseDeletesKnownDevices,
  newDeviceMailFacts,
  staffReadsAuditPayload,
  aiModelVendors,
  anyAdminCancels,
  cancelRefusedOnceThePurgeStarted,
  deleteAccountEndsMembershipAndQueuesErasureInOneTx,
  deleteAccountRefusedWhileLocked,
  deleteWorkspaceDialogNeedsTypedName,
  deletionNoticeShowsDateAndSignOut,
  appLabels,
  DELETION_SENTENCES,
  deletedFallback,
  deletedMark,
  endMembershipDropsEmail,
  eraseAsksHubSpotToDeleteContactAndDeals,
  eraseAsksResendToDeleteContact,
  eraseDeletesBlogSubscription,
  eraseDeletesRegistrationCopies,
  eraseDeletesSigninAccount,
  exportCoversAllTime,
  exportLabels,
  exportZipEntries,
  dialogStartsExportAndAsksTick,
  noticeOffersExportToAdmins,
  graceDays,
  staffPurgeWaitHours,
  purgeRefusesTheScheduler,
  gotrueVersion,
  nothingPrunesSigninAuditLog,
  signinScanFiles,
  staffLogEntryFacts,
  migrationUps,
  staffLogIsAppendOnly,
  lockRefusesWrites,
  purgeDeletesFilesThenRows,
  purgeErasesEveryNonRemovedMember,
  readSource,
  readinessConfirmMailHours,
  readinessContactOnlyAtThePress,
  readinessHeldColumns,
  readinessHeldHours,
  readinessHeldPurgedHourly,
  readinessLinkWorksOnce,
  resolveMarksRemovedMembers,
  workspaceExportIsMerged,
  aiProviderHosts,
  confirmLinkIsSingleUseAndExpires,
  confirmOverwritesSubscriber,
  confirmPageSaysOneClickUnsubscribe,
  confirmStoresConfirmedAt,
  confirmationMailGoesThroughResend,
  newsletterCodeNamesHubSpot,
  newsletterGoFiles,
  newsletterIntakeFields,
  newsletterPendingHours,
  newsletterResendPropertyKeys,
  productionRegion,
  BLOG_CHAT_PARAGRAPH,
  resubscribeReplacesRequest,
  rulePutsUnsubscribeInEveryBroadcast,
  sidebarOpensAccountPage,
  syncBlogAddsSegmentAndTopic,
  unconfirmedPurgeDays,
  unconfirmedPurgeKeepsAddressData,
  workerNamesHubSpot,
} from './privacyCodeFacts.test.util'

const SRC_DIR = fileURLToPath(new URL('.', import.meta.url))
const PRIVACY_TSX = join(SRC_DIR, 'Privacy.tsx')

const html = renderToStaticMarkup(createElement(Privacy))

// One row per ledger claim that had no render assertion.
const LEDGER_NEEDLES: readonly (readonly [string, string])[] = [
  ['C1 consent-gated', 'It runs only if you have allowed analytics'],
  ['C2 the product runs Google Analytics', `The signed-in ASComply product at ${APP_HOSTNAMES[0]} runs Google Analytics too`],
  ['C5 no identifying detail', 'We never send Google your name, your email address, your company'],
  ['C6 two cookies', 'Google Analytics sets two cookies on your device'],
  ['C6 the _ga names', 'One is named _ga; the other starts _ga_'],
  ['C7 transfer out of Nigeria and the EEA', 'outside Nigeria and outside the EEA'],
  ['C9 Google Signals off', 'We have Google Signals turned off'],
  ['C11 HubSpot receives the answers', 'Booking a demo sends your answers to HubSpot'],
  ['C12 the name is split', 'split from the single full name you typed'],
  ['C13 empties are dropped', 'Anything left empty is not sent at all'],
  ['C16 the form sends HubSpot no pages', 'The form carries your answers and nothing else: it does not send HubSpot the pages you visited'],
  ['C17 no advertising network', 'We run no advertising network on this site'],
  ['C18 the notice is the control', 'The cookie notice on this site is where you choose'],
  ['C32 Accept covers the chat', 'Accept allows Google Analytics and the HubSpot live chat'],
  ['C33 the app identifies by account email', 'There it also tells HubSpot the email address of the account you are signed in with'],
  ['C34 sign-out deletes the chat', 'Signing out removes the chat from the page and deletes HubSpot'],
  ['C35 the Library shows the chat', 'If you have allowed analytics, the Library shows HubSpot'],
  ['C36 the Blog shows the chat', 'If you have allowed analytics, the Blog shows HubSpot'],
  ['E1 optional answers are pre-selected', 'come with an answer already selected when the form opens'],
  ['E2 the separate marketing box is quoted from code', MARKETING_CONSENT_TEXT],
  ['E3 Google sets the _ga cookies', 'These two are set by Google, not by our own code'],
  ['C37 the product is hosted in South Africa', `the documents you upload on Google Cloud, in its South Africa region (${HOSTING_REGION}, Johannesburg)`],
  ['lede: no third company', 'Your browser loads nothing on this site from, and sends nothing to, any other company'],
]

// AC7: each mechanism must state what it does NOT stop. Deleting either
// qualification left Privacy.render.test.tsx green.
const WITHDRAWAL_NEEDLES: readonly (readonly [string, string])[] = [
  ['W3 lead-in', 'Block or clear cookies for this site'],
  // The condition is load-bearing: unqualified, this claim is false under the
  // denied default (consent.ts CONSENT_DEFAULT_ANALYTICS), because no tag loads.
  [
    'W3 does not stop the measurement, once analytics is allowed',
    'If you have allowed analytics, it does not stop the measurement itself',
  ],
  // Without this the denied branch could be deleted and every other row stays green.
  [
    'W3 there is nothing to stop, while analytics is not allowed',
    'If you have not allowed analytics, Google is not measuring you at all, so there is nothing here to stop.',
  ],
  ['W4 does not stop fonts or the form', 'It does not affect the fonts and it does not affect the demo form'],
  ['W5 lead-in', 'Block googletagmanager.com with a content blocker'],
  ['W5 does not stop the fonts', 'It does not stop the fonts, which come from a different Google host'],
  ['W7 none of the four stops the fonts', 'None of the four stops Google Fonts'],
]

describe('AC1: every ledger claim survives on the page', () => {
  it('C37 the region on the page is the one production deploys to', () => {
    expect(HOSTING_REGION).toBe(productionRegion())
  })

  it.each(LEDGER_NEEDLES)('%s', (_id, needle) => {
    expect(html).toContain(needle)
  })

  it('C2 no sentence says the product runs no Google Analytics', () => {
    expect(html).not.toContain('runs no Google Analytics')
  })
})

describe('AC7: each withdrawal mechanism states what it does not stop', () => {
  it.each(WITHDRAWAL_NEEDLES)('%s', (_id, needle) => {
    expect(html).toContain(needle)
  })
})

describe('AC9: the declared measure is the rendered measure', () => {
  it('the prose element carries max-width equal to PROSE_MAX_WIDTH, not just the data attribute', () => {
    // A mutation setting maxWidth to 900 while data-prose-max stayed 720 kept
    // every existing row green — LAND-04-05 compares the two in a browser.
    const tag = html.match(/<[^>]*data-testid="privacy-prose"[^>]*>/)?.[0]
    expect(tag, 'privacy-prose tag not found').toBeDefined()
    expect(tag).toContain(`max-width:${PROSE_MAX_WIDTH}px`)
    expect(tag).toContain(`data-prose-max="${PROSE_MAX_WIDTH}"`)
  })

  it('the prose block is nested inside the container, not a sibling', () => {
    // LAND-04-05 measures the prose column inside the container; swapping the
    // two testids keeps the presence assertions green.
    const container = html.indexOf('data-testid="privacy-container"')
    const prose = html.indexOf('data-testid="privacy-prose"')
    expect(container).toBeGreaterThan(-1)
    expect(prose).toBeGreaterThan(container)
    expect(html.slice(container, prose)).not.toContain('</div>')
  })
})

describe('AC1: the hostname is imported, never retyped', () => {
  it('Privacy.tsx imports PRODUCTION_HOSTNAMES and carries no hostname literal', () => {
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*PRODUCTION_HOSTNAMES[^}]*\}\s*from\s*['"]\.\.\/hubspot['"]/)
    expect(src, 'the hostname is retyped instead of read from the allowlist').not.toContain('www.ascomply.com')
  })
})

describe('mobile: nothing can force horizontal scroll', () => {
  it('the page declares only max-widths, never a fixed width', () => {
    // 390px viewport - 32px container padding either side = 326px of content.
    // A `width:` would ignore that; a `max-width:` cannot.
    expect(html.match(/[^-]width:/g) ?? []).toHaveLength(0)
  })
})

describe('outline', () => {
  it('one h1 and no h3 — LAND-04-03 swaps out the sites only other h1', () => {
    expect(html.match(/<h1/g) ?? []).toHaveLength(1)
    expect(html.match(/<h3/g) ?? []).toHaveLength(0)
    expect((html.match(/<h2/g) ?? []).length).toBeGreaterThan(0)
  })
})

// T3-16, T3-19 and the docs sweep the mount falsifies. Oracles only: none of them
// pins wording this file invented.

describe('T3-16 (AC-9): the C18 needle is retargeted, not dropped', () => {
  it('a C18 row still exists and no longer pins a denial', () => {
    expect(LEDGER_NEEDLES.length, 'the ledger needle table shrank').toBeGreaterThanOrEqual(17)
    const rows = LEDGER_NEEDLES.filter(([id]) => id.startsWith('C18'))
    expect(rows.length, 'expected exactly one C18 row').toBe(1)

    const needle = rows[0][1]
    expect(needle.length, 'the C18 needle is empty').toBeGreaterThan(0)
    for (const denial of ['no privacy control', 'no notice, no toggle', 'is being built', 'does not exist yet']) {
      expect(needle.toLowerCase(), `C18 still pins a denial: "${needle}"`).not.toContain(denial)
    }
    // The it.each row above already asserts the needle is on the page, so deleting
    // the replacement sentence from Privacy.tsx turns C18 red.
    expect(html, `C18 needle is not on the page: "${needle}"`).toContain(needle)
  })
})

describe('T3-19 (AC-12): both branches of the W3 passage are pinned', () => {
  it('the denied branch has a needle of its own beside the allowed one', () => {
    const rows = WITHDRAWAL_NEEDLES.filter(([id]) => id.startsWith('W3'))
    expect(rows.length, 'expected a W3 lead-in plus both branches').toBeGreaterThanOrEqual(3)

    const allowed = rows.filter(([, needle]) => /if you have allowed analytics/i.test(needle))
    const denied = rows.filter(([, needle]) => /have not allowed analytics/i.test(needle))
    expect(allowed.length, 'the allowed branch lost its needle').toBe(1)
    expect(denied.length, 'the denied branch has no needle — deleting that sentence stays green').toBe(1)

    for (const [id, needle] of rows) {
      expect(html, `${id} is not on the page`).toContain(needle)
    }
  })
})

// T4-10, T4-12, T4-13, T4-14 (task-563). The control makes three already-shipped privacy
// sentences reachable rather than aspirational; these tie the two surfaces together so
// they cannot diverge again.

function privacyParagraphs(needle: string): string[] {
  return html.split('</p>').filter((segment) => segment.includes(needle))
}

// A split segment carries the heading above the paragraph too, so a needle matched off an
// <h2> would pass as if it were body copy. Trim to the paragraph's own open tag.
function paragraphBody(segment: string): string {
  const at = segment.lastIndexOf('<p')
  expect(at, 'no paragraph open tag in this segment').toBeGreaterThan(-1)
  return segment.slice(at)
}

describe('T4-10 (AC-11): the page describes reopening iff a reopen control renders', () => {
  const footerHtml = renderToStaticMarkup(createElement(Footer, { onBookDemo: () => undefined }))
  // C18's anchor. It is the sentence LAND-05-03 shipped and the control made honest — but
  // it describes WHERE you choose, not that you may choose AGAIN, so it cannot carry the
  // biconditional on its own. REOPEN_CLAIM does that.
  const CHOICE_ANCHOR = 'The cookie notice on this site is where you choose'
  const REOPEN_CLAIM = 'brings the notice back with the setting you last chose'

  const reopenControlRenders = (markup: string): boolean =>
    Array.from(markup.matchAll(/<button[^>]*>([^<]*)<\/button>/g)).some((m) => /cookie choices/i.test(m[1]))
  const reopenClaimRenders = (markup: string): boolean => markup.includes(REOPEN_CLAIM)

  it('control: both detectors fire on planted markup and stay quiet on shipped siblings', () => {
    expect(footerHtml.length).toBeGreaterThan(0)
    expect(html.length).toBeGreaterThan(0)
    expect(reopenControlRenders('<button type="button">Cookie choices</button>')).toBe(true)
    expect(reopenControlRenders('<button class="ios-link">Book a demo</button>')).toBe(false)
    expect(reopenClaimRenders(`<p>Cookie choices ${REOPEN_CLAIM}.</p>`)).toBe(true)
    expect(reopenClaimRenders(`<p>${CHOICE_ANCHOR}: Accept allows it.</p>`), 'the detector fires on the wrong sentence').toBe(
      false,
    )
  })

  it('the two are equal — delete the control OR delete the reopen sentence and this goes red', () => {
    expect(
      reopenControlRenders(footerHtml),
      'the page claims a reopen control the footer does not render, or the reverse',
    ).toBe(reopenClaimRenders(html))
  })

  it('the reopen sentence names the control and says where it is, in one paragraph', () => {
    const hits = privacyParagraphs(REOPEN_CLAIM)
    expect(hits.length, 'expected exactly one paragraph describing the reopen').toBe(1)
    const para = paragraphBody(hits[0])
    expect(para, 'the sentence does not name the control a visitor must find').toContain('Cookie choices')
    // The published copy promises the control is on EVERY page. App.render.test.tsx
    // sweeps every route the SPA serves so this promise cannot go stale silently.
    expect(para, 'the sentence does not say where the control is').toContain('at the foot of every page')
    expect(para, 'the choice anchor and the reopen sentence drifted apart').toContain(CHOICE_ANCHOR)
  })
})

describe('T4-12 (AC-12): asc_consent is disclosed, and E3 is not softened to buy it', () => {
  const E3 = 'These two are set by Google, not by our own code'

  it('control: the splitter works and E3 sits in exactly one paragraph', () => {
    expect(html.split('</p>').length, 'the page rendered no paragraphs').toBeGreaterThan(1)
    expect(privacyParagraphs(E3).length, 'E3 must stay in exactly one paragraph').toBe(1)
  })

  it('E3 survives verbatim', () => {
    expect(html, 'ledger claim E3 was weakened or removed').toContain(E3)
  })

  it('the page names asc_consent, says the device holds it, and says it stops the notice returning', () => {
    expect(html, 'the consent record is not disclosed anywhere on the page').toContain('asc_consent')
    const hits = privacyParagraphs('asc_consent')
    expect(hits.length, 'expected exactly one paragraph naming asc_consent').toBe(1)
    const para = paragraphBody(hits[0])
    expect(para, 'asc_consent is named in a heading, not in body copy').toContain('asc_consent')
    expect(para, 'the disclosure does not say where the record is held').toMatch(/your (?:device|browser)/i)
    expect(para, 'the disclosure does not mention the notice').toMatch(/notice/i)
    expect(para, 'the disclosure does not say it is what stops the notice returning').toMatch(
      /again|back|reappear|return|every visit|each visit/i,
    )
    // applyChoice on Reject writes asc_consent and the cookie expiries, nothing else.
    // The page says so; without this the clause is the one sentence here nothing pins.
    expect(para, 'the disclosure drops what Reject writes').toMatch(/only thing our own code writes/i)
    expect(para, 'the Reject clause does not name Reject').toContain('Reject')
    expect(para, 'the record is not disclosed as a cookie of ours').toMatch(/cookie of our own/)
  })

  // The one exception to "the only thing our own code writes": inviteLink.ts, pinned by its own tests.
  const INVITE_CLAUSE = 'session storage on the invite page only and cleared when the tab closes'

  it('the page names the invite token as the one exception', () => {
    const para = paragraphBody(privacyParagraphs('asc_consent')[0]).replace(/\s+/g, ' ')
    expect(para, 'the page does not disclose the invite token').toContain(INVITE_CLAUSE)
    expect(para, 'the exception must sit before the only-thing clause').toMatch(/invite link(?:&#x27;|')s token[^.]*only thing our own code writes/)
  })
})

describe('T4-13 (AC-13): the page says WHY a reload matters after a Reject that follows an Accept', () => {
  const RELOAD = 'reload the page to clear that out too'

  it('control: the reload instruction is on the page, in exactly one paragraph', () => {
    expect(html, 'the reload instruction anchor is gone').toContain(RELOAD)
    expect(privacyParagraphs(RELOAD).length).toBe(1)
  })

  it('the residual is explained: the already-loaded script can re-create the _ga cookies', () => {
    const para = paragraphBody(privacyParagraphs(RELOAD)[0])
    expect(para).toContain(RELOAD)
    expect(para, 'no causal clause — the page still only instructs, it never explains').toMatch(/re-?creat/i)
    expect(para, 'the causal clause does not name what comes back').toContain('_ga')
  })
})

// pm-approved copy: change these strings only with a new approval.
const APPROVED_INTRO =
  'Three other companies receive information about your visit. Google serves the fonts this site is typeset in, and measures how the site is used if you have allowed analytics. HubSpot stores the answers you give if you book a demo, and runs our live chat and records the pages you visit if you have allowed analytics. Sentry receives a report when a page fails, and measures how long pages take to load. Your browser loads nothing on this site from, and sends nothing to, any other company.'
const APPROVED_MONITORING =
  "We use Sentry to find out when something breaks or runs slowly. When a page on this site or in the signed-in ASComply product shows an error, your browser sends Sentry a report. Each page you open also sends Sentry how long it took to load. These reports say what went wrong or how long it took, which page it happened on (the address without anything after a '?'), and your browser, operating system and device type. This happens on every visit to the live site, whatever you chose on the cookie notice. It is how we keep the site working. It is not analytics, and it is not used to measure how you use the site. Sentry does not store your IP address. It sets no cookies and writes nothing to your browser's storage. It never receives what you type into the demo form. When signing in, signing up, resetting a password or keeping you signed in fails on our side, our sign-in service sends Sentry a report that may include the email address of the account involved. Sentry stores these reports in the EU. Our preview and test builds send Sentry nothing."
const APPROVED_FONTS =
  "This happens on every page of this site, every time, whatever you decide about analytics. It is not behind the analytics switch and it is not behind any consent check, and none of the controls further down stops it. Sentry's error and performance reports, described below, are the only other flow on this site with no consent gate."

// SSR escapes ASCII ' to &#x27;; copy is compared as a visitor reads it.
const plainText = (markup: string): string =>
  markup
    .replace(/<[^>]*>/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

const MONITORING_H2 = /<h2[^>]*>Error and performance monitoring<\/h2>/g

describe('sentry: the page discloses Sentry', () => {
  it('the lede is the approved text, in one paragraph', () => {
    const hits = privacyParagraphs('Three other companies receive information about your visit')
    expect(hits.length, 'expected exactly one lede paragraph').toBe(1)
    expect(plainText(paragraphBody(hits[0]))).toBe(APPROVED_INTRO)
    expect(html).not.toContain('Two other companies')
    expect(html).not.toContain('Your browser loads nothing on this site from any other company')
  })

  it('the monitoring section is the approved text, between HubSpot and withdrawal', () => {
    expect(html.match(MONITORING_H2) ?? [], 'expected exactly one monitoring h2').toHaveLength(1)
    const heading = html.search(MONITORING_H2)
    const booking = html.indexOf('>If you book a demo</h2>')
    const lastHubspot = html.indexOf('The form carries your answers and nothing else')
    const stop = html.indexOf('>How to stop being measured</h2>')
    expect(booking, 'control: the demo section anchor is gone').toBeGreaterThan(-1)
    expect(lastHubspot, 'control: the last HubSpot sentence anchor is gone').toBeGreaterThan(booking)
    expect(stop, 'control: the withdrawal section anchor is gone').toBeGreaterThan(-1)
    expect(heading).toBeGreaterThan(lastHubspot)
    expect(heading).toBeLessThan(stop)

    // One paragraph, then straight into the withdrawal heading.
    const after = html.slice(heading).replace(MONITORING_H2, '')
    const section = after.match(/^\s*<p[^>]*>([\s\S]*?)<\/p>\s*<h2[^>]*>How to stop being measured<\/h2>/)
    expect(section, 'the heading is not followed by exactly one paragraph and then the withdrawal heading').not.toBeNull()
    expect(plainText(section![1])).toBe(APPROVED_MONITORING)
  })

  it('the load-time sentence tracks the landing sample rate', () => {
    const rate = sentryOptions({
      service: 'landing',
      dsn: 'https://public@o1.ingest.de.sentry.io/1',
      release: 'r',
    })!.tracesSampleRate
    expect(typeof rate).toBe('number')
    expect(html.includes('Each page you open')).toBe(rate === 1)
    expect(html.includes('Some of the pages you open')).toBe(rate !== 1)
  })

  it('the fonts paragraph names the other ungated flow', () => {
    const hits = privacyParagraphs('not behind any consent check')
    expect(hits.length, 'expected exactly one fonts paragraph').toBe(1)
    const para = paragraphBody(hits[0])
    expect(para).toContain('Sentry')
    expect(para).toContain('no consent gate')
    expect(plainText(para)).toBe(APPROVED_FONTS)
  })

  it('the withdrawal passage no longer says a visitor who declined is not measured at all', () => {
    expect(html, 'control: the replacement sentence is missing').toContain(
      'If you have not allowed analytics, Google is not measuring you at all',
    )
    expect(html).not.toContain('you are not being measured at all')
    expect(html).not.toContain('it is the one flow on this site with no gate')
  })
})

describe('sentry: the page makes every new monitoring sentence', () => {
  it('each new monitoring claim is a sentence the page makes', () => {
    const KEYS: Record<string, string> = {
      C23: 'shows an error',
      C24: 'how long it took to load',
      C25: 'your browser, operating system and device type',
      C26: 'every visit to the live site',
      C27: 'not analytics',
      C28: 'does not store your IP address',
      C29: 'no cookies',
      C30: 'what you type into the demo form',
      C31: 'stores these reports in the EU',
    }
    const page = plainText(html)
    expect(Object.keys(KEYS), 'one key per new claim').toHaveLength(9)
    for (const [id, key] of Object.entries(KEYS)) {
      expect(page, `${id}: the page lacks "${key}"`).toContain(key)
    }
  })
})

// The page and the ledger describe what notifications sends to HubSpot and Resend.
// Facts come from the Go and TS that send them (privacyCodeFacts.test.util.ts), not from the story.
describe('AUTH-17-09: the page quotes the consent copy from code', () => {
  it('the page quotes the marketing sentence and the notice from code', () => {
    expect(MARKETING_CONSENT_TEXT.length, 'control: the marketing sentence is empty').toBeGreaterThan(0)
    expect(PRODUCT_EMAIL_NOTICE.length, 'control: the notice is empty').toBeGreaterThan(0)
    const page = plainText(html)
    expect(page, 'the page does not quote MARKETING_CONSENT_TEXT').toContain(MARKETING_CONSENT_TEXT)
    expect(page, 'the page does not quote PRODUCT_EMAIL_NOTICE').toContain(PRODUCT_EMAIL_NOTICE)

    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*MARKETING_CONSENT_TEXT[^}]*\}\s*from\s*['"]\.\/MarketingConsent['"]/)
    expect(src).toMatch(/import\s*\{[^}]*PRODUCT_EMAIL_NOTICE[^}]*\}\s*from\s*['"]\.\/RegisterModal['"]/)
    expect(src, 'the marketing sentence is retyped, not imported').not.toContain(MARKETING_CONSENT_TEXT)
    expect(src, 'the notice is retyped, not imported').not.toContain(PRODUCT_EMAIL_NOTICE)
  })
})

// Pending the user's copy sign-off (Q15).
const PROPOSED_CHAT_SECTION = [
  `If you have allowed analytics, ${PRODUCTION_HOSTNAMES[0]}, our Feature Library at ${PRODUCTION_HOSTNAMES[0]}${LIBRARY_BASE} and our Blog at ${PRODUCTION_HOSTNAMES[0]}${BLOG_BASE} show HubSpot's live chat, so that you can write to us from any page. Its code loads from ${CHAT_SCRIPT_HOST} only after you choose Accept. Before you choose, or if you choose Reject, HubSpot's chat and tracking code does not load. Our preview and test builds never load it.`,
  `Whatever you type into the chat, including any name or email address you give there, goes to HubSpot, where we read it and reply. HubSpot's code also records which pages of those sites you open, the address you arrived from, your screen size and language, and a fingerprint it computes from your browser, under a randomly generated identifier kept in its cookies. It sends all of this to HubSpot addresses at ${HUBSPOT_CHAT_DOMAINS.slice(0, -1).join(', ')} and ${HUBSPOT_CHAT_DOMAINS[HUBSPOT_CHAT_DOMAINS.length - 1]}.`,
  "Choosing Reject removes the chat from the page, deletes HubSpot's cookies and tells HubSpot's code to send nothing more. The code itself stays loaded in any of our pages you have open until you reload them.",
]

// Pending the user's copy sign-off (Q15).
const PROPOSED_APP_CHAT_PARAGRAPH = `In the signed-in ASComply product at ${APP_HOSTNAMES[0]}, the chat loads the same way, only if you have allowed analytics. There it also tells HubSpot the email address of the account you are signed in with, so that we know who is writing to us. HubSpot files the screens of the product you open, and anything you type into the chat, under a contact record with that address. Cookie choices, at the foot of the product's sidebar, brings the cookie notice back. Signing out removes the chat from the page and deletes HubSpot's cookies, so the next person to use your browser does not see your conversation.`

const CHAT_H2 = />Live chat<\/h2>/g
const chatSectionHtml = (): string => {
  const at = html.search(CHAT_H2)
  const rest = html.slice(at).replace(CHAT_H2, '')
  const next = rest.indexOf('<h2')
  return next < 0 ? rest : rest.slice(0, next)
}

describe('CHAT-01-03: the page describes the HubSpot chat', () => {
  it('PC-01 one Live chat section between the demo section and the account section', () => {
    expect(html.match(CHAT_H2) ?? [], 'expected exactly one Live chat h2').toHaveLength(1)
    const at = html.search(CHAT_H2)
    expect(at).toBeGreaterThan(html.indexOf('>If you book a demo</h2>'))
    expect(html.indexOf('>If you book a demo</h2>')).toBeGreaterThan(-1)
    expect(at).toBeLessThan(html.indexOf('>If you create an account</h2>'))
    const paragraphs = Array.from(chatSectionHtml().matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g), (m) => plainText(m[1]))
    expect(paragraphs).toEqual([PROPOSED_CHAT_SECTION[0], PROPOSED_CHAT_SECTION[1], PROPOSED_APP_CHAT_PARAGRAPH, PROPOSED_CHAT_SECTION[2]])
  })

  it('PC-07 the no-analytics-anywhere sentence is gone', () => {
    expect(html).not.toContain('There is no analytics code anywhere inside the signed-in ASComply product')
  })

  it('PC-09 the app host is quoted from APP_HOSTNAMES', () => {
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*APP_HOSTNAMES[^}]*\}\s*from\s*['"]\.\.\/hubspot['"]/)
    expect(src, 'the app host is retyped').not.toContain('app.ascomply.com')
    expect(plainText(html)).toContain(APP_HOSTNAMES[0])
  })

  it('PC-02 the chat hosts are quoted from hubspotChat', () => {
    const text = plainText(html)
    expect(text).toContain(CHAT_SCRIPT_HOST)
    for (const domain of HUBSPOT_CHAT_DOMAINS) expect(text, domain).toContain(domain)
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*CHAT_SCRIPT_HOST[^}]*\}\s*from\s*['"]\.\.\/hubspotChat['"]/)
    expect(src).toMatch(/import\s*\{[^}]*HUBSPOT_CHAT_DOMAINS[^}]*\}\s*from\s*['"]\.\.\/hubspotChat['"]/)
    expect(src, 'a chat host is retyped').not.toContain('hs-scripts.com')
    expect(src, 'a chat host is retyped').not.toContain('usemessages.com')
  })

  it('PC-04 the cookie section names the HubSpot cookies before asc_consent, with no table', () => {
    const names = [...HUBSPOT_COOKIE_NAMES, '__hs_do_not_track']
    const hits = html.split('</p>').filter((seg) => names.every((n) => seg.includes(n)))
    expect(hits.length, 'expected exactly one paragraph naming every HubSpot cookie').toBe(1)
    const count = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][HUBSPOT_COOKIE_NAMES.length]
    expect(hits[0], 'the Reject count matches the cookie list').toContain(`deletes all ${count}.`)
    const at = html.indexOf(hits[0])
    expect(at).toBeGreaterThan(html.indexOf('>Cookies on your device</h2>'))
    expect(at).toBeLessThan(html.indexOf(privacyParagraphs('asc_consent')[0]))
    expect(html).not.toContain('<table')
  })

  it('PC-05 the demo paragraph no longer denies the tracking cookie', () => {
    expect(html).not.toContain('We do not send HubSpot your browsing history')
    const anchor = html.indexOf('The form carries your answers and nothing else')
    expect(anchor).toBeGreaterThan(-1)
    expect(anchor).toBeLessThan(html.search(MONITORING_H2))
  })
})

describe('AUTH-17-09: no Resend region claim without a vendor citation', () => {
  const REGION =
    /\b(?:regions?|located|locations?|countr(?:y|ies)|EU|EEA|Europe|European|US|USA|U\.S\.|United States|America|Ireland|Frankfurt|Germany|data cent(?:er|re)s?)\b/
  const NO_CLAIM = /\bno\b[^.]*\b(?:region|location|country)\b|\b(?:region|location)\b[^.]*\b(?:not|never) (?:claimed|stated|named|given)\b|\bno claim\b/i
  const sentencesOf = (text: string): string[] => text.split(/(?<=[.!?])\s+/)
  const claimsRegion = (sentence: string): boolean => sentence.includes('Resend') && REGION.test(sentence) && !NO_CLAIM.test(sentence)

  const pageText = html.replace(/<\/(?:p|li|h\d)>/g, '\n').replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'")

  it('control: the detector fires on a region claim and stays quiet on shipped and meta sentences', () => {
    expect(claimsRegion('Resend stores your contacts in the EU.')).toBe(true)
    expect(claimsRegion('Resend does not store data in the US.')).toBe(true)
    expect(claimsRegion('The page makes no Resend region claim.')).toBe(false)
    expect(claimsRegion('HubSpot holds all of this on their EU servers.')).toBe(false)
    expect(claimsRegion('Resend receives your email address.')).toBe(false)
  })

  it('PC-03 the Live chat section claims no region', () => {
    const chatSentences = sentencesOf(plainText(chatSectionHtml()))
    expect(chatSentences.length, 'control: the chat section has sentences').toBeGreaterThan(5)
    expect(REGION.test('HubSpot stores chat messages in the EU.'), 'control: the detector fires').toBe(true)
    expect(chatSentences.filter((sentence) => REGION.test(sentence))).toEqual([])
  })

  it('no Resend region claim without a vendor citation', () => {
    const pageResend = sentencesOf(pageText.replace(/\s*\n\s*/g, ' \n')).flatMap((s) => s.split('\n')).filter((s) => s.includes('Resend'))
    expect(pageResend.length, 'the page does not name Resend, so there is nothing to check').toBeGreaterThan(0)
    expect(pageResend.filter(claimsRegion), 'the page claims a Resend region').toEqual([])

  })

  it('PB-06 no Blog-section Resend sentence claims a region, and the page holds no eu-west-1', () => {
    const blog = sentencesOf(plainText(blogSectionHtml()))
    const resend = blog.filter((s) => s.includes('Resend'))
    expect(resend.length, 'control: the Blog section names Resend').toBeGreaterThan(2)
    expect(resend.filter(claimsRegion), 'a Blog sentence claims a Resend region').toEqual([])
    expect(pageText).not.toContain('eu-west-1')
  })
})

// pm-approved copy: change only with a new approval.
const APPROVED_AI_SECTION = [
  'This section is separate from the analytics and the demo form above. It is about documents you choose to upload to the signed-in ASComply product. When you upload an invoice document, our server sends its content to an AI provider so that the invoice can be read. That content is the text of the document, or page images when a scanned PDF has no text. For a spreadsheet, it is the column headings and the first few rows.',
  `The provider is OpenRouter (${AI_PROVIDER_HOST}). It passes each request to an AI model made by Google (the Gemini model, not Google Analytics) or by TypeSafe. Your browser sends the document to our server only; our server makes the call to OpenRouter. What OpenRouter, Google and TypeSafe do with what they receive is set by their own terms.`,
]

const AI_H2 = 'If you upload invoice documents'
const aiSectionHtml = (): string => {
  const heading = `>${AI_H2}</h2>`
  const at = html.indexOf(heading)
  expect(at, 'the upload section heading is missing').toBeGreaterThanOrEqual(0)
  const afterH2 = html.slice(at + heading.length)
  const next = afterH2.indexOf('<h2')
  return next < 0 ? afterH2 : afterH2.slice(0, next)
}

describe('ENGI-10: the upload section discloses AI processing', () => {
  const upload = () => {
    const section = aiSectionHtml()
    const paragraphs = Array.from(section.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g), (m) => plainText(m[1]))
    return { section, paragraphs, text: plainText(section) }
  }

  it('the upload section sits between account and monitoring', () => {
    const at = (h: string) => html.indexOf(`>${h}</h2>`)
    expect(html.match(/If you upload invoice documents<\/h2>/g) ?? []).toHaveLength(1)
    expect(at('If you create an account')).toBeGreaterThan(-1)
    expect(at('If you create an account')).toBeLessThan(at(AI_H2))
    expect(at(AI_H2)).toBeLessThan(at('Error and performance monitoring'))
  })

  it('the approved section wording is pinned as a literal', () => {
    const { paragraphs } = upload()
    expect(paragraphs).toEqual(APPROVED_AI_SECTION)
  })

  it('the section is scoped apart from analytics', () => {
    const { text } = upload()
    expect(text).toContain('separate from the analytics and the demo form above')
    expect(text).toContain('not Google Analytics')
    const needle = html.indexOf('We never send Google your name')
    expect(needle).toBeGreaterThan(-1)
    expect(needle).toBeLessThan(html.indexOf(`>${AI_H2}</h2>`))
  })

  it('the section is two paragraphs', () => {
    const { section } = upload()
    expect(section.trimStart().startsWith('<p')).toBe(true)
    expect(section.match(/<p[\s>]/g) ?? []).toHaveLength(2)
    expect(section).not.toMatch(/<(?:ul|ol|li)[\s>]/)
  })

  it('the section says the server sends the document to an AI provider', () => {
    const { text } = upload()
    expect(text).toContain('our server sends its content to an AI provider')
    expect(text).toContain('invoice document')
  })

  it('the section names the three recipients', () => {
    const { text } = upload()
    for (const name of ['OpenRouter', 'Google', 'TypeSafe']) expect(text).toContain(name)
  })

  it('the host is quoted from AI_PROVIDER_HOST, which equals both Go endpoints', () => {
    const { text } = upload()
    expect(aiProviderHosts()).toEqual([AI_PROVIDER_HOST])
    expect(text).toContain(AI_PROVIDER_HOST)
    expect(readFileSync(PRIVACY_TSX, 'utf8').match(/openrouter\.ai/g) ?? []).toHaveLength(1)
  })

  it('the named model vendors are the models in use', () => {
    const { text } = upload()
    expect(aiModelVendors()).toEqual(['google', 'typesafe'])
    for (const v of aiModelVendors()) expect(text.toLowerCase()).toContain(v)
  })

  it('the browser is not the sender', () => {
    const { text } = upload()
    expect(text).toContain('Your browser sends the document to our server only')
  })
})

describe('ENGI-10: no training, retention, region, deletion or law claim in the upload section', () => {
  const CLAIM = /train|retain|retention|kept|stored|storage|delete|region|located|hosted|EU\b|EEA|United States|\bUS\b|NDPA|GDPR|complian|keep|\bdays?\b|\bmonths?\b|\byears?\b|erase|remov|purge|discard|europe|european|week/i
  const sentencesOf = (text: string): string[] => text.split(/(?<=[.!?])\s+/)

  it('control: the claim detector fires on planted sentences', () => {
    for (const planted of [
      'OpenRouter does not use your documents for training',
      'stored in the EU',
      'kept for 30 days',
      'deleted after use',
      'complies with the NDPA',
      'They keep it for a while',
      'removed within a month',
      'Training on your documents is off.',
      'Retention is set by OpenRouter.',
      'Stored in Europe.',
      'Deleted after reading.',
      'Kept for a week.',
      'Data stays in the European Union.',
    ])
      expect(CLAIM.test(planted), planted).toBe(true)
    for (const shipped of APPROVED_AI_SECTION.flatMap(sentencesOf)) expect(CLAIM.test(shipped), shipped).toBe(false)
  })

  it('the section makes no training, retention, region, deletion or compliance claim', () => {
    const sentences = sentencesOf(plainText(aiSectionHtml()))
    expect(sentences.length).toBeGreaterThan(1)
    expect(sentences.filter((s) => CLAIM.test(s))).toEqual([])
  })

  it('the page names no data-protection law as satisfied', () => {
    const page = plainText(html)
    for (const law of ['NDPA', 'GDPR', 'Data Protection Act']) expect(page).not.toContain(law)
    expect(page).toContain('we do not claim here that it satisfies any particular data-protection law')
  })
})

// Not yet approved: wording approval is owed at the epic review (U2, Q31). Rename to APPROVED_* once given.
const PROPOSED_EXPLAIN_SECTION =
  "This is also about the signed-in ASComply product. When you click Explain on a rule that an invoice breaks, our server sends that invoice's details and the rule's result to the same AI provider, so that it can explain the problem in plain words and suggest a correction. Nothing is sent until you click Explain, and a suggested correction is saved only when you accept it."

const EXPLAIN_H2 = 'If you ask for an explanation'
const explainSectionHtml = (): string => {
  const heading = `>${EXPLAIN_H2}</h2>`
  const at = html.indexOf(heading)
  expect(at, 'the explanation section heading is missing').toBeGreaterThanOrEqual(0)
  const afterH2 = html.slice(at + heading.length)
  const next = afterH2.indexOf('<h2')
  return next < 0 ? afterH2 : afterH2.slice(0, next)
}

describe('ENGI-17: the explanation section discloses the Explain call', () => {
  it('ENGI-17: the explanation section sits after uploads and before monitoring', () => {
    const at = (h: string) => html.indexOf(`>${h}</h2>`)
    expect(html.match(/If you ask for an explanation<\/h2>/g) ?? []).toHaveLength(1)
    expect(at('If you upload invoice documents')).toBeGreaterThan(-1)
    expect(at('If you upload invoice documents')).toBeLessThan(at(EXPLAIN_H2))
    expect(at(EXPLAIN_H2)).toBeLessThan(at('Error and performance monitoring'))
  })

  it('ENGI-17: the explanation section is the proposed text, in one paragraph', () => {
    const section = explainSectionHtml()
    expect(section.match(/<p[\s>]/g) ?? []).toHaveLength(1)
    expect(plainText(section)).toBe(PROPOSED_EXPLAIN_SECTION)
  })

  it('ENGI-17: the section says nothing is sent until Explain is clicked', () => {
    const text = plainText(explainSectionHtml())
    expect(text).toContain('Nothing is sent until you click Explain')
    expect(text).toContain('saved only when you accept it')
  })

  it('ENGI-17: the explanation section makes no training, retention, region or compliance claim', () => {
    const CLAIM = /train|retain|retention|kept|stored|storage|delete|region|located|hosted|EU\b|EEA|United States|\bUS\b|NDPA|GDPR|complian|keep|\bdays?\b|\bmonths?\b|\byears?\b|erase|remov|purge|discard|europe|european|week/i
    const sentences = plainText(explainSectionHtml()).split(/(?<=[.!?])\s+/)
    expect(sentences.length).toBeGreaterThan(1)
    expect(sentences.filter((s) => CLAIM.test(s))).toEqual([])
  })
})

const BLOG_H2 = 'The Blog and its newsletter'
function blogSectionHtml(): string {
  const heading = `>${BLOG_H2}</h2>`
  const at = html.indexOf(heading)
  expect(at, 'the Blog section heading is missing').toBeGreaterThanOrEqual(0)
  const afterH2 = html.slice(at + heading.length)
  const next = afterH2.indexOf('<h2')
  return next < 0 ? afterH2 : afterH2.slice(0, next)
}
const blogText = (): string => plainText(blogSectionHtml())

describe('BLOG-10: the Blog section matches the newsletter code', () => {
  it('PB-03 the stored fields are the intake fields and the Resend properties: email, categories, frequency', () => {
    expect(newsletterIntakeFields()).toEqual(['CategoryIDs', 'Email', 'Frequency'])
    expect(newsletterResendPropertyKeys()).toEqual(['blog_categories', 'blog_frequency'])
    const text = blogText()
    expect(text).toContain('your work email address, the topics you want and how often you want to hear from us')
    expect(text).toContain('your email address, your topics, how often you want to hear from us and the time you confirmed')
    expect(text).toContain('with the same three details')
  })

  it('PB-04 the hours in the section are the request expiry interval', () => {
    const hours = newsletterPendingHours()
    expect(hours).toBeGreaterThan(0)
    expect(blogText()).toContain(`within ${hours} hours expires`)
  })

  it('PB-05 no newsletter code names HubSpot, and the Blog section names it for the chat sentence and one negation', () => {
    expect(newsletterGoFiles(), 'population: every newsletter*.go is scanned').toEqual(['newsletter.go', 'newsletter_handlers.go', 'newsletter_mode.go', 'newsletter_resend.go', 'newsletter_worker.go'])
    expect(workerNamesHubSpot(), 'control: worker.go names HubSpot').toBe(true)
    expect(newsletterCodeNamesHubSpot()).toBe(false)
    const hubspotSentences = (t: string): string[] => t.split(/(?<=[.!?])\s+/).filter((s) => s.includes('HubSpot'))
    const blogSentences = (): string[] =>
      Array.from(blogSectionHtml().matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)).flatMap((m) => hubspotSentences(plainText(m[1])))
    const expected = [...hubspotSentences(BLOG_CHAT_PARAGRAPH), 'Nothing from the newsletter goes to HubSpot.']
    expect(expected, 'control: the pinned paragraph has one HubSpot sentence').toHaveLength(2)
    expect(blogSentences()).toEqual(expected)
    expect([...blogSentences(), 'Another sentence names HubSpot.'], 'control: a third HubSpot sentence is rejected').not.toEqual(expected)
  })

  it('PB-09 the link is single-use and expires, a second sign-up replaces it, and confirmed_at is stored', () => {
    expect(confirmLinkIsSingleUseAndExpires()).toBe(true)
    expect(resubscribeReplacesRequest()).toBe(true)
    expect(confirmOverwritesSubscriber()).toBe(true)
    expect(confirmStoresConfirmedAt()).toBe(true)
    const text = blogText()
    for (const needle of [
      'with a one-time link',
      'its link stops working',
      'sign up again with the new choices',
      'the time you confirmed',
    ]) {
      expect(text, `missing "${needle}"`).toContain(needle)
    }
  })

  it('PB-10 the confirmation mail goes through Resend, and the Blog list add carries the properties', () => {
    expect(confirmationMailGoesThroughResend()).toBe(true)
    expect(syncBlogAddsSegmentAndTopic()).toBe(true)
    const text = blogText()
    expect(text).toContain('Resend, the service we use to send email, receives your address to deliver that email')
    expect(text).toContain('We also add you to our Blog list in Resend')
  })

  it('PB-11 the unsubscribe sentence stands only while the rule and the confirm page say it', () => {
    expect(rulePutsUnsubscribeInEveryBroadcast(), 'contacts.md no longer puts the unsubscribe tag in every blog broadcast').toBe(true)
    expect(confirmPageSaysOneClickUnsubscribe(), 'the confirm page no longer says one-click unsubscribe').toBe(true)
    expect(blogText()).toContain('Every newsletter email we send you carries a one-click unsubscribe link from Resend')
  })

  it('PB-12 the frequency is stored on the Resend contact, and the section says staff follow it', () => {
    expect(newsletterResendPropertyKeys()).toContain('blog_frequency')
    expect(blogText()).toContain('We send the newsletter by hand, and we follow the frequency you chose.')
  })

  it('PB-07 the stop route is the monitored contact, imported not retyped', () => {
    const para = Array.from(blogSectionHtml().matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)).map((m) => m[1]).pop() ?? ''
    expect(plainText(para)).toContain(`email ${PRIVACY_CONTACT} and we will act on it`)
    expect(para).toContain(`mailto:${PRIVACY_CONTACT}`)
    expect(html).not.toContain('e.iroha@ascomply.com')
    const src = readFileSync(PRIVACY_TSX, 'utf8')
    const blogSrc = src.slice(src.indexOf(`<h2 style={H2}>${BLOG_H2}</h2>`), src.indexOf('<h2 style={H2}>Google Fonts</h2>'))
    expect(blogSrc, 'control: the Blog source slice is empty').toContain('PRIVACY_CONTACT')
    expect(blogSrc, 'the Blog section retypes an address').not.toContain('@ascomply.com')
  })
})

describe("HEALTH-07: the sign-in service's reports", () => {
  const SIGN_IN_SENTENCE =
    'our sign-in service sends Sentry a report that may include the email address of the account involved.'
  const sentences = (text: string): string[] => text.split(/(?<=\.)\s+/)
  const DENIAL = /(never|not|no)\b[^.]*(email|name|identif)/i

  it('the sign-in sentence sits before the EU sentence', () => {
    const text = plainText(html)
    const at = text.indexOf(SIGN_IN_SENTENCE)
    expect(at, 'the sign-in sentence is missing').toBeGreaterThan(-1)
    expect(at).toBeGreaterThan(text.indexOf('what you type into the demo form'))
    expect(at).toBeLessThan(text.indexOf('stores these reports in the EU'))
  })

  it('no sentence denies the email', () => {
    expect(DENIAL.test('Sentry never receives your email.'), 'control: the matcher misses a denial').toBe(true)
    const hits = sentences(plainText(html)).filter((s) => s.includes('Sentry') && DENIAL.test(s))
    expect(hits).toEqual([])
  })

  it('the records paragraph names Sentry', () => {
    // The records sentence sits in a list item, not a <p>.
    const hits = html.split('</li>').filter((segment) => segment.includes('records we hold'))
    expect(hits).toHaveLength(1)
    const para = plainText(hits[0].slice(hits[0].lastIndexOf('<li')))
    expect(para).toContain('Sentry')
    expect(para).toContain('email address')
    const sentry = sentences(para).find((s) => s.includes('Sentry error report')) ?? ''
    expect(sentry, 'control: the Sentry sentence is missing').not.toBe('')
    expect(sentry).not.toMatch(/delete|days|months/i)
  })
})

describe('DEL-10-01: APP_LABELS are the labels the app renders', () => {
  it('DEL-10-01 APP_LABELS equal the labels the app renders', () => {
    expect(appLabels()).toEqual(APP_LABELS)
  })

  it('DEL-10-01 appLabels throws when a label moves', () => {
    const src = {
      account: "export const DELETE_ACCOUNT = { title: 'Delete my account' } as const",
      workspace: '',
      data: '',
      glyphs: '',
    }
    expect(() => appLabels(src)).toThrow(/ACCOUNT_PAGE title not found/)
  })

  it('DEL-10-01 the sidebar name card opens Your account', () => {
    expect(sidebarOpensAccountPage()).toBe(true)
  })

  it('DEL-10-01 control: sidebarOpensAccountPage is false when the card opens another page', () => {
    const planted = `<button type="button" onClick={() => ctx.nav('settings')} data-testid="identity-card-account" aria-label="Your account">`
    expect(sidebarOpensAccountPage(planted)).toBe(false)
  })
})

describe('DEL-10-02: the account section states the deletion rules', () => {
  const sentence = (id: string): string => DELETION_SENTENCES.find((x) => x.id === id)!.text
  const swap = (rel: string, from: string | RegExp, to: string): string => {
    const src = readSource(rel)
    const out = src.replace(from, to)
    expect(out, `the planted edit missed ${rel}`).not.toBe(src)
    return out
  }
  const ADMIN = 'internal/platform/auth/gotrueadmin/gotrueadmin.go'
  const VENDOR = 'internal/notifications/vendor_erase.go'
  const ERASE = 'internal/notifications/erase.go'

  it('DEL-10-02 A3 the erasure deletes the sign-in account by a hard delete', () => {
    expect(eraseDeletesSigninAccount()).toBe(true)
  })

  it('DEL-10-02 control: a soft delete is not a hard delete', () => {
    const planted = swap(ADMIN, 'c.call(ctx, http.MethodDelete, userID)', 'c.call(ctx, http.MethodDelete, userID, `{"should_soft_delete":true}`)')
    expect(eraseDeletesSigninAccount(readSource(ERASE), planted)).toBe(false)
  })

  it('DEL-10-02 A3 the HubSpot step deletes the contact and its deals', () => {
    expect(eraseAsksHubSpotToDeleteContactAndDeals()).toBe(true)
    expect(eraseAsksHubSpotToDeleteContactAndDeals(swap(VENDOR, '/associations/deals', '/associations/notes'))).toBe(false)
  })

  it('DEL-10-02 A3 the Resend step deletes the contact', () => {
    expect(eraseAsksResendToDeleteContact()).toBe(true)
    const planted = swap(VENDOR, /http\.MethodDelete, r\.baseURL\+"\/contacts\/"/, 'http.MethodGet, r.baseURL+"/contacts/"')
    expect(eraseAsksResendToDeleteContact(planted)).toBe(false)
  })

  it('DEL-10-02 A3 the sweep deletes the Blog subscription and the registration copies', () => {
    expect(eraseDeletesBlogSubscription()).toBe(true)
    expect(eraseDeletesRegistrationCopies()).toBe(true)
    expect(eraseDeletesBlogSubscription(swap(ERASE, 'blog_subscription_requests WHERE', 'blog_other WHERE'))).toBe(false)
    expect(eraseDeletesRegistrationCopies(swap(ERASE, 'DELETE FROM registrant_handoffs', 'DELETE FROM other'))).toBe(false)
  })

  it('DEL-10-02 A4 the mark and the fallback are the ones the history renders', () => {
    expect(deletedMark()).toBe(DELETED_MARK)
    expect(deletedFallback()).toBe('Deleted member')
    expect(sentence('A4')).toContain(DELETED_MARK)
    expect(sentence('A4')).toContain(deletedFallback())
  })

  it('DEL-10-02 A4 the history resolves a removed member through RemovedName', () => {
    expect(resolveMarksRemovedMembers()).toBe(true)
    expect(resolveMarksRemovedMembers(swap('internal/actor/resolve.go', 'out[subject] = RemovedName(displayName)', 'out[subject] = Name(displayName, email, subject)'))).toBe(false)
  })

  it('DEL-10-02 A4 the membership drops the email', () => {
    expect(endMembershipDropsEmail()).toBe(true)
    expect(endMembershipDropsEmail(swap('internal/tenancy/store.go', "SET status = 'removed', email = NULL,", "SET status = 'removed',"))).toBe(false)
  })

  it('DEL-10-02 A6 the number of days is the triggers', () => {
    expect(graceDays()).toBe(DELETION_GRACE_DAYS)
    expect(sentence('A6')).toContain(`${DELETION_GRACE_DAYS} days`)
  })

  it('DEL-10-02 A6 a later redefinition of the guard changes the days', () => {
    const redefined = `-- +goose Up\nCREATE OR REPLACE FUNCTION public.tenants_deletion_guard() RETURNS trigger AS $$ BEGIN NEW.deletion_due_at := NEW.deletion_scheduled_at + interval '14 days'; RETURN NEW; END $$ LANGUAGE plpgsql;\n-- +goose Down\nSELECT 1;`
    expect(graceDays([...migrationUps(), redefined])).toBe(14)
    expect(graceDays([...migrationUps(), redefined, '-- +goose Up\n-- CREATE OR REPLACE FUNCTION tenants_deletion_guard() $$ interval \'9 days\' $$'])).toBe(14)
  })

  it('DEL-10-02 A6 a member cannot delete their own account while the workspace is locked', () => {
    const AD = 'internal/tenancy/account_deletion.go'
    expect(sentence('A6')).toContain('While it is locked, a member cannot delete their own account.')
    expect(deleteAccountRefusedWhileLocked()).toBe(true)
    const readOnly = swap(AD, 'db.WithinRequestTenantTx(ctx, s.pool, func(tx pgx.Tx) error {', 'db.WithinRequestTenantTxOpts(ctx, s.pool, pgx.TxOptions{AccessMode: pgx.ReadOnly}, func(tx pgx.Tx) error {')
    expect(deleteAccountRefusedWhileLocked(readOnly)).toBe(false)
    const tenant = readSource('internal/platform/db/tenant.go')
    expect(deleteAccountRefusedWhileLocked(readSource(AD), tenant.replace('return ErrWorkspaceLocked', 'return nil'))).toBe(false)
  })

  it('DEL-10-02 A6 the lock refuses writes and any admin cancels', () => {
    expect(lockRefusesWrites()).toBe(true)
    expect(anyAdminCancels()).toBe(true)
    const planted = swap('internal/tenancy/workspace_deletion.go', 'if role != "admin" {', 'if role != "admin" || id.Subject != "deletion_scheduled_by" {')
    expect(anyAdminCancels(planted)).toBe(false)
    const bypass = swap('internal/tenancy/workspace_deletion.go', 'return s.cancelScheduledDeletion(ctx, &token)', 'return s.cancelByLinkAnyone(ctx, token)')
    expect(anyAdminCancels(bypass)).toBe(false)
  })

  it('DEL-10-02 A6 the purge deletes files before rows and erases every non-removed member', () => {
    expect(purgeDeletesFilesThenRows()).toBe(true)
    expect(purgeErasesEveryNonRemovedMember()).toBe(true)
    const src = readSource('internal/workspacepurge/purge.go')
    const swapped = src.replace('document.DeleteTenantObjects(', 'p.purgeRows(ctx, tenantID, members, objects); document.DeleteTenantObjects(')
    expect(purgeDeletesFilesThenRows(swapped)).toBe(false)
    expect(purgeErasesEveryNonRemovedMember(swap('internal/workspacepurge/purge.go', "status <> 'removed'", "status = 'active'"))).toBe(false)
  })

  it('DEL-10-02 A2 the membership ends and the erasure is queued in one transaction', () => {
    expect(sentence('A2')).toContain('your place in it ends at once and we queue the erasure')
    expect(deleteAccountEndsMembershipAndQueuesErasureInOneTx()).toBe(true)
    const AD = 'internal/tenancy/account_deletion.go'
    expect(deleteAccountEndsMembershipAndQueuesErasureInOneTx(swap(AD, 'notifications.EnqueueErasure(ctx, tx,', 'notifications.EnqueueErasure(ctx, s.pool,'))).toBe(false)
    expect(deleteAccountEndsMembershipAndQueuesErasureInOneTx(swap(AD, 'endMembership(ctx, tx, caller.Subject)', 'endMembership(ctx, tx, heirUserID)'))).toBe(false)
    expect(deleteAccountEndsMembershipAndQueuesErasureInOneTx(swap(AD, 'db.WithinRequestTenantTx(ctx, s.pool, func(tx pgx.Tx) error {', 'func(tx pgx.Tx) error {'))).toBe(false)
  })

  it('DEL-10-02 A5 the admin types the workspace name to confirm', () => {
    const DLG = 'frontend/app/src/components/DeleteWorkspaceDialog.tsx'
    const LIB = 'frontend/app/src/lib/workspaceDeletion.ts'
    expect(sentence('A5')).toContain('types the workspace name to confirm')
    expect(deleteWorkspaceDialogNeedsTypedName()).toBe(true)
    expect(deleteWorkspaceDialogNeedsTypedName(swap(DLG, 'disabled={!canConfirm}', 'disabled={pending}'))).toBe(false)
    const onInput = readSource(DLG).replace('disabled={!canConfirm}', 'disabled={pending}').replace('<input', '<input disabled={!canConfirm}')
    expect(onInput).toContain('<input disabled={!canConfirm}')
    expect(deleteWorkspaceDialogNeedsTypedName(onInput)).toBe(false)
    expect(deleteWorkspaceDialogNeedsTypedName(swap(DLG, 'nameMatches(typed, name) && !pending', '!pending'))).toBe(false)
    expect(deleteWorkspaceDialogNeedsTypedName(readSource(DLG), swap(LIB, 'return typed === name', 'return true'))).toBe(false)
  })

  it('SECAUD-11 A6 R2 the staff wait is StaffPurgeWait', () => {
    const SRC = 'internal/tenancy/staff_deletion.go'
    expect(staffPurgeWaitHours()).toBe(STAFF_PURGE_WAIT_HOURS)
    expect(sentence('A6')).toContain(`${STAFF_PURGE_WAIT_HOURS} hours`)
    expect(sentence('R2')).toContain(`${STAFF_PURGE_WAIT_HOURS} hours`)
    expect(staffPurgeWaitHours(swap(SRC, '48 * time.Hour', '24 * time.Hour'))).toBe(24)
  })

  it('SECAUD-11 A6 the staff member who requested the deletion cannot start it', () => {
    const SRC = 'internal/tenancy/staff_deletion.go'
    expect(sentence('A6')).toContain('A staff member who requested the deletion cannot start it')
    expect(purgeRefusesTheScheduler()).toBe(true)
    expect(purgeRefusesTheScheduler(swap(SRC, 'return refuse("same_approver", ErrPurgeSameStaff)', 'return refuse("same_approver", ErrPurgeWaitingPeriod)'))).toBe(false)
  })

  it('DEL-10-02 A6 members see the date and can sign out', () => {
    const NOTICE = 'frontend/app/src/components/WorkspaceDeletionNotice.tsx'
    expect(sentence('A6')).toContain('Members see the date it will be deleted and can sign out')
    expect(deletionNoticeShowsDateAndSignOut()).toBe(true)
    expect(deletionNoticeShowsDateAndSignOut(swap(NOTICE, 'deletionNoticeBody(formatDueDate(dueAt)', "deletionNoticeBody(''"))).toBe(false)
    expect(deletionNoticeShowsDateAndSignOut(swap(NOTICE, 'onClick={onSignOut}', 'onClick={cancel}'))).toBe(false)
    expect(deletionNoticeShowsDateAndSignOut(swap(NOTICE, '{isAdmin && (', '{isAdmin && (\n<button onClick={onSignOut} />'))).toBe(false)
  })

  it('DEL-10-02 A6 a cancel is refused once the purge started', () => {
    const WD = 'internal/tenancy/workspace_deletion.go'
    expect(sentence('A6')).toContain('Any admin can cancel the deletion until it starts')
    expect(cancelRefusedOnceThePurgeStarted()).toBe(true)
    expect(cancelRefusedOnceThePurgeStarted(swap(WD, 'return ErrDeletionUnderway', 'return err'))).toBe(false)
    const relaxed = '-- +goose Up\nCREATE OR REPLACE FUNCTION public.tenants_purge_guard() RETURNS trigger AS $$ BEGIN RETURN NEW; END $$ LANGUAGE plpgsql;\n-- +goose Down\nSELECT 1;'
    expect(cancelRefusedOnceThePurgeStarted(readSource(WD), readSource('internal/tenancy/tenancy.go'), [...migrationUps(), relaxed])).toBe(false)
    expect(cancelRefusedOnceThePurgeStarted(readSource(WD), swap('internal/tenancy/tenancy.go', 'case errors.Is(err, ErrDeletionUnderway):\n\t\treturn http.StatusConflict', 'case errors.Is(err, ErrDeletionUnderway):\n\t\treturn http.StatusBadRequest'))).toBe(false)
  })

  // The page says "export" if and only if the export is merged.
  const exportClaimMatches = (merged: boolean, text: string): boolean => merged === /\bexport/i.test(text)

  it('DEL-10-02 the page mentions the export iff the export is merged', () => {
    const account = DELETION_SENTENCES.filter((x) => /^[AE]/.test(x.id)).map((x) => x.text).join(' ')
    expect(workspaceExportIsMerged()).toBe(true)
    expect(exportClaimMatches(workspaceExportIsMerged(), account)).toBe(true)
    expect(exportClaimMatches(false, account)).toBe(false)
    expect(exportClaimMatches(true, account.replace(/export/gi, 'copy'))).toBe(false)
  })
})

describe('DEL-10-04: the export sentence states what the merged code backs', () => {
  const e1 = (): string => DELETION_SENTENCES.find((x) => x.id === 'E1')!.text
  const swap = (rel: string, from: string | RegExp, to: string): string => {
    const src = readSource(rel)
    const out = src.replace(from, to)
    expect(out, `the planted edit missed ${rel}`).not.toBe(src)
    return out
  }
  const WS = 'internal/archive/workspace.go'
  const DLG = 'frontend/app/src/components/DeleteWorkspaceDialog.tsx'
  const NOTICE = 'frontend/app/src/components/WorkspaceDeletionNotice.tsx'

  it("DEL-10-04 the export contents are the ZIP's", () => {
    const entries = exportZipEntries()
    expect(entries).toEqual(['companies/', 'documents/', 'audit_log.csv'])
    expect(exportZipEntries(swap(WS, 'bw.WriteBodyFrom("documents/"', 'bw.WriteBodyFrom("files/"'))).not.toContain('documents/')
    expect(exportZipEntries(swap(WS, 'bw.streamCSV("audit_log.csv"', 'bw.streamCSV("log.csv"'))).not.toContain('audit_log.csv')
    expect(exportZipEntries(swap(WS, '"companies/"+dir', '"entities/"+dir'))).not.toContain('companies/')
    expect(e1()).toContain('evidence bundle of every company')
    expect(e1()).toContain('every original uploaded document')
    expect(e1()).toContain('the audit log')
    expect(e1()).toContain('one ZIP file')
  })

  it('DEL-10-04 the ZIP covers all time, every company and every document', () => {
    expect(exportCoversAllTime()).toBe(true)
    expect(e1()).toContain('over all time')
    expect(exportCoversAllTime(swap(WS, 'req := allTime', 'req := Request{}'))).toBe(false)
    expect(exportCoversAllTime(swap(WS, 'FROM business_entities ORDER BY', "FROM business_entities WHERE tin <> '' ORDER BY"))).toBe(false)
    expect(exportCoversAllTime(swap(WS, '` ORDER BY created_at, id LIMIT $1`', '` WHERE filename IS NOT NULL ORDER BY created_at, id LIMIT $1`'))).toBe(false)
    expect(exportCoversAllTime(swap(WS, '"_" + now.UTC().Format("20060102") + ".zip"', '"_" + now.UTC().Format("20060102") + ".tar"'))).toBe(false)
  })

  it('DEL-10-04 the export labels equal the app\'s', () => {
    expect(exportLabels()).toEqual(EXPORT_LABELS)
    expect(e1()).toContain(`${EXPORT_LABELS.button} starts`)
    expect(e1()).toContain(`“${EXPORT_LABELS.tick}”`)
    expect(exportLabels(swap('frontend/app/src/lib/workspaceExport.ts', "button: 'Download export'", "button: 'Export all'"))).not.toEqual(EXPORT_LABELS)
    expect(exportLabels(swap('frontend/app/src/lib/workspaceExport.ts', "tick: 'I downloaded the export'", "tick: 'Done'"))).not.toEqual(EXPORT_LABELS)
  })

  it('DEL-10-04 the dialog starts the export and the confirm waits on the tick', () => {
    expect(dialogStartsExportAndAsksTick()).toBe(true)
    expect(dialogStartsExportAndAsksTick(swap(DLG, 'canConfirm = exported && ', 'canConfirm = '))).toBe(false)
    expect(dialogStartsExportAndAsksTick(swap(DLG, 'onClick={exp.start}', 'onClick={confirm}'))).toBe(false)
    expect(dialogStartsExportAndAsksTick(swap(DLG, 'checked={exported}', 'checked={pending}'))).toBe(false)
  })

  it('DEL-10-04 the locked notice offers the export to admins only', () => {
    expect(noticeOffersExportToAdmins()).toBe(true)
    expect(e1()).toContain('the notice offers the admin')
    expect(noticeOffersExportToAdmins(swap(NOTICE, '{isAdmin && (\n              <button\n                onClick={exp.start}', '{(\n              <button\n                onClick={exp.start}'))).toBe(false)
    expect(noticeOffersExportToAdmins(swap(NOTICE, 'data-testid="deletion-notice-export"', 'data-testid="x"'))).toBe(false)
  })
})

describe('DEL-10-03: the retention section states how long each copy lasts', () => {
  const REPO = join(SRC_DIR, '..', '..', '..', '..')
  const sentence = (id: string): string => DELETION_SENTENCES.find((x) => x.id === id)!.text

  it('DEL-10-03 R2 the 30 is the trigger\'s', () => {
    expect(graceDays()).toBe(DELETION_GRACE_DAYS)
    expect(sentence('R2')).toContain(`${DELETION_GRACE_DAYS} days`)
  })

  it('DEL-10-03 R3 and R4 quote the operator-confirmed 7', () => {
    // gcloud read 2026-10-26: Cloud SQL retainedBackups 7, transactionLogRetentionDays 7; bucket soft delete 604800 s.
    expect(BACKUP_DAYS).toBe(7)
    expect(FILE_RECOVERY_DAYS).toBe(7)
    expect(sentence('R3')).toContain(`${BACKUP_DAYS} days`)
    expect(sentence('R4')).toContain(`${FILE_RECOVERY_DAYS} days`)
  })

  it('DEL-10-03 the new numbers are not retyped in Privacy.tsx', () => {
    const src = readSource('frontend/landing/src/components/Privacy.tsx')
    expect(src).not.toMatch(/\b(30|7) days\b/)
    expect(Array.from(src.matchAll(/export const (\w+_DAYS) = (\d+)/g), (m) => `${m[1]}=${m[2]}`)).toEqual([
      'DELETION_GRACE_DAYS=30',
      'BACKUP_DAYS=7',
      'FILE_RECOVERY_DAYS=7',
      'UNCONFIRMED_DAYS=7',
    ])
  })

  it('DEL-10-03 R5 the GoTrue version that was read is the one pinned', () => {
    const dockerfile = readFileSync(join(REPO, 'sidecar/auth/Dockerfile'), 'utf8')
    expect(gotrueVersion()).toBe('2.200.0')
    expect(gotrueVersion(dockerfile.replace('auth:v2.200.0@', 'auth:v2.201.0@'))).not.toBe('2.200.0')
  })

  it('DEL-10-03 R5 nothing in this repo prunes the sign-in audit table', () => {
    expect(nothingPrunesSigninAuditLog()).toBe(true)
    expect(nothingPrunesSigninAuditLog([['internal/x.go', 'package x'], ['internal/y.sql', 'DELETE FROM auth.audit_log_entries WHERE created_at < now()']])).toBe(false)
    expect(nothingPrunesSigninAuditLog([['db/bootstrap.sql', 'DELETE FROM auth.audit_log_entries']])).toBe(false)
    expect(nothingPrunesSigninAuditLog([['scripts/prune.sh', 'psql -c "delete from audit_log_entries"']])).toBe(false)
    expect(nothingPrunesSigninAuditLog([['Makefile', '\t@psql -c "DELETE FROM AUTH.AUDIT_LOG_ENTRIES"']])).toBe(false)
    expect(nothingPrunesSigninAuditLog([['internal/a.go', '// auth.audit_log_entries is GoTrue\'s\n/* audit_log_entries */'], ['db/a.sql', '-- audit_log_entries\n/* audit_log_entries */'], ['scripts/a.sh', '# audit_log_entries'], ['x.yml', 'a: 1 # audit_log_entries']])).toBe(true)
  })

  it('DEL-10-03 R5 the audit-table scan reads a real population', () => {
    const files = signinScanFiles()
    expect(files.length).toBeGreaterThan(200)
    expect(files).toContain('sidecar/auth/Dockerfile')
    expect(files).toContain('internal/workspacepurge/purge.go')
    expect(files).toContain('db/bootstrap.sql')
    expect(files).toContain('Makefile')
    expect(files).toContain('docker-compose.yml')
    expect(files.some((f) => f.startsWith('scripts/'))).toBe(true)
    expect(files.some((f) => /_test\.go$/.test(f))).toBe(false)
  })

  it('DEL-10-03 R7 the staff row holds the id, the due date and two counts', () => {
    expect(staffLogEntryFacts()).toEqual({ event: 'workspace.purged', keys: ['due_at', 'members', 'objects'] })
    expect(staffLogIsAppendOnly()).toBe(true)
    const ups = migrationUps()
    expect(ups.length).toBeGreaterThan(100)
    const i = ups.findIndex((m) => m.includes('CREATE TRIGGER staff_audit_log_no_update_delete'))
    expect(i).toBeGreaterThanOrEqual(0)
    const sql = ups[i]
    const with0 = (m: string) => ups.map((x, j) => (j === i ? m : x))
    expect(staffLogIsAppendOnly(with0(sql.replace('BEFORE UPDATE OR DELETE', 'BEFORE UPDATE')))).toBe(false)
    expect(staffLogIsAppendOnly(with0(sql.replace('BEFORE TRUNCATE', 'BEFORE INSERT')))).toBe(false)
    const raise = "RAISE EXCEPTION 'staff_audit_log is append-only: % is not permitted', TG_OP"
    expect(sql).toContain(raise)
    expect(staffLogIsAppendOnly(with0(sql.replace(raise, `-- ${raise}`)))).toBe(false)
    const later = (m: string) => [...ups, `-- +goose Up\n${m}\n-- +goose Down\nSELECT 1;`]
    expect(staffLogIsAppendOnly(later('DROP TRIGGER staff_audit_log_no_update_delete ON public.staff_audit_log;'))).toBe(false)
    expect(staffLogIsAppendOnly(later('/* x */ DROP TRIGGER IF EXISTS staff_audit_log_no_truncate ON public.staff_audit_log;'))).toBe(false)
    expect(staffLogIsAppendOnly(later('DROP FUNCTION public.staff_audit_log_append_only();'))).toBe(false)
    expect(
      staffLogIsAppendOnly(later('CREATE OR REPLACE FUNCTION public.staff_audit_log_append_only() RETURNS trigger AS $$ BEGIN RETURN NEW; END; $$ LANGUAGE plpgsql;')),
    ).toBe(false)
    expect(staffLogIsAppendOnly(later('DROP TABLE public.staff_audit_log;'))).toBe(false)
    expect(staffLogIsAppendOnly(later('ALTER TABLE public.staff_audit_log RENAME TO staff_log_old;'))).toBe(false)
    expect(staffLogIsAppendOnly(later('-- DROP TRIGGER staff_audit_log_no_update_delete ON public.staff_audit_log;'))).toBe(true)
  })

  it('DEL-10-03 control: a payload with a name key fails R7', () => {
    const src = readSource('internal/workspacepurge/purge.go')
    const planted = src.replace('"objects": objects,', '"objects": objects,\n\t\t\t\t"name": name,')
    expect(planted).not.toBe(src)
    expect(staffLogEntryFacts(planted).keys).not.toEqual(staffLogEntryFacts().keys)
  })
})

describe('AUDIT-13-08: the sign-in record sentences state what the code does', () => {
  const ROOT = join(SRC_DIR, '..', '..', '..', '..')
  const sentence = (id: string): string => ACCOUNT_RECORD_SENTENCES.find((x) => x.id === id)!.text
  const swap = (rel: string, from: string | RegExp, to: string): string => {
    const src = readSource(rel)
    const out = src.replace(from, to)
    expect(out, `the planted edit missed ${rel}`).not.toBe(src)
    return out
  }

  it('accountEventsRecordIpAndDevice', () => {
    const phrases: Record<string, string> = {
      'account.password_reset_completed': 'completes a password reset',
      'account.password_reset_requested': 'asks for',
      'account.sign_in_blocked': 'is blocked after too many attempts',
      'account.sign_in_failed': 'fails to sign in with a wrong password',
      'account.signed_in': 'signs in to your account',
      'account.signed_out': 'signs out',
    }
    expect(accountEventNames()).toEqual(Object.keys(phrases).sort())
    for (const p of Object.values(phrases)) expect(sentence('P1')).toContain(p)
    expect(accountEventNames(swap('internal/audit/account_events.go', '"account.signed_out",', '"account.signed_out",\n"account.x",'))).not.toEqual(Object.keys(phrases).sort())
    const six = Object.keys(phrases).sort()
    expect(accountEventsRecorded()).toEqual(six)
    const gw = gatewaySource()
    const call = 'recordAccountEvent(r, events, log, AccountEvent{Event: EventSignedOut, UserID: claims.Subject})'
    expect(gw).toContain(call)
    expect(accountEventsRecorded(gw.replace(call, '_ = AccountEvent{Event: EventSignedOut, UserID: claims.Subject}'))).not.toEqual(six)
    expect(accountEventPayloadKeys()).toEqual(['device', 'ip_address', 'occurred_at'])
    expect(sentence('P1')).toContain('with the IP address and the browser and operating system')
    expect(sentence('P1')).toContain('signs in to your account through the sign-in form')
    expect(accountEventPayloadKeys(swap('internal/accountevents/audit_job.go', 'json:"ip_address"', 'json:"ip"'))).not.toContain('ip_address')
    expect(accountEventPayloadKeys(swap('internal/accountevents/audit_job.go', 'a.Event, p)', 'a.Event, nil)'))).toEqual([])
  })

  it('createdAcceptedRecordIpAndDevice', () => {
    const both = ['device', 'invitation_id', 'ip_address', 'role']
    expect(createdAcceptedDetailKeys()['workspace.provisioned']).toEqual(expect.arrayContaining(['device', 'ip_address']))
    expect(createdAcceptedDetailKeys()['invitation.accepted']).toEqual(both)
    expect(sentence('P5')).toContain('with the IP address and the browser and operating system of that request')
    const S = 'internal/tenancy/store.go'
    expect(createdAcceptedDetailKeys(swap(S, '"role": role, "ip_address": ip, "device": device,', '"role": role, "device": device,'))['invitation.accepted']).not.toContain('ip_address')
    expect(createdAcceptedDetailKeys(swap(S, '"ip_address": ip, "device": device,\n\t\t})', '"ip_address": ip,\n\t\t})'))['workspace.provisioned']).not.toContain('device')
  })

  it('createdAcceptedDetailIsAdminOrSelf', () => {
    const F = 'internal/audit/filter.go'
    const R = 'internal/audit/reader.go'
    const A = 'internal/audit/account_events.go'
    const filter = readSource(F)
    const reader = readSource(R)
    const account = readSource(A)
    expect(createdAcceptedDetailIsAdminOrSelf()).toBe(true)
    expect(sentence('P5')).toContain("only your workspace's admins, and the member a record is about when that member can read the workspace-wide entries, see its IP")
    expect(createdAcceptedDetailIsAdminOrSelf(filter, reader, swap(A, '"account.signed_out",', '"account.signed_out",\n"invitation.accepted",'))).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(swap(F, 'names := bind(AccountEvents)\n\t\tconditions = append(conditions, "(a.entity_id', 'names := bind(append(AccountEvents, "invitation.accepted"))\n\t\tconditions = append(conditions, "(a.entity_id'), reader, account)).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(filter, swap(R, /"workspace\.provisioned":\s+\{\},/, ''), account)).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(filter, reader, swap(A, '[]string{"ip_address", "device"}', '[]string{"ip_address"}'))).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(filter, reader, swap(A, '[]string{"workspace.provisioned", "invitation.accepted"}', '[]string{"invitation.accepted"}'))).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(swap(F, /return "\(CASE WHEN a\.event = ANY[\s\S]*?END\)"/, 'return "a.payload"'), reader, account)).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(swap(F, 'AND NOT (kv.key = ANY(', 'AND (kv.key = ANY('), reader, account)).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(swap(F, '` + hidden + `)`', '`)`'), reader, account)).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(filter, swap(R, 'be.name, ` + payload +', 'be.name, a.payload`+'), account)).toBe(false)
    expect(createdAcceptedDetailIsAdminOrSelf(filter, swap(R, 'be.name, ` + payload +', 'be.name, A.Payload`+'), account)).toBe(false)
  })

  it('P5 states no first session', () => {
    // The page, not the constant: a confirm mints no session, so no first-session record exists.
    const page = html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
    expect(page, 'control: the P5 paragraph is on the page').toContain('records it with the IP address and the browser and operating system of that request')
    expect(page).not.toMatch(/first session/i)
    expect(page).not.toContain('is not recorded as a sign-in')
  })

  it('accountEventsSelfOnlyForNonAdmins', () => {
    const F = 'internal/audit/filter.go'
    expect(accountRowsAreSelfOnly()).toBe(true)
    expect(accountRowsAreSelfOnly(swap(F, '(a.event <> ALL("+names+") OR a.actor = "+bind(f.scope.self)+")', '(a.event <> ALL("+names+") OR true)'))).toBe(false)
    expect(accountRowsAreSelfOnly(swap(F, 'AND a.actor = "+bind(f.scope.self)', 'AND true"+bind(f.scope.self)'))).toBe(false)
    expect(staffReadsAuditPayload()).toBe(true)
    const ups = migrationUps()
    expect(staffReadsAuditPayload([...ups, '-- +goose Up\nREVOKE SELECT (id, event, actor, payload) ON public.audit_log FROM staff_reader;'])).toBe(false)
    expect(staffReadsAuditPayload([...ups, '-- +goose Up\n-- REVOKE SELECT (payload) ON public.audit_log FROM staff_reader;'])).toBe(true)
    expect(staffReadsAuditPayload([])).toBe(false)
    expect(adminFollowsTheRole()).toBe(true)
    const store = readSource('internal/audit/store.go')
    const seam = readSource('internal/platform/db/tenant.go')
    expect(adminFollowsTheRole(store.replace('f.scope.admin = admin || inProcess', 'f.scope.admin = true'), seam)).toBe(false)
    expect(adminFollowsTheRole(store.replace("m.role = 'admin'", "m.role <> 'admin'"), seam)).toBe(false)
    expect(adminFollowsTheRole(store.replace('f.scope.self = id.Subject', 'f.scope.self = ""'), seam)).toBe(false)
    expect(adminFollowsTheRole(store, seam.replace("OR m.role = 'admin' OR m.all_clients", 'OR m.all_clients'))).toBe(false)
    expect(staffSearchReadsAccountRows()).toBe(true)
    const staffMig = '-- +goose Up\nCREATE FUNCTION public.staff_read_audit_log(p uuid) RETURNS TABLE (id bigint) AS $$\nDECLARE q text := \'SELECT a.id, a.tenant_id, t.name, a.created_at, a.event, a.actor, m.display_name, m.email, a.payload FROM public.audit_log a WHERE true\';\nBEGIN RETURN; END $$;'
    expect(staffSearchReadsAccountRows([staffMig])).toBe(true)
    expect(staffSearchReadsAccountRows([staffMig.replace('WHERE true', "WHERE a.event NOT LIKE ''account.%''")])).toBe(false)
    expect(staffSearchReadsAccountRows([staffMig.replace('m.email, a.payload', "m.email, '{}'::jsonb")])).toBe(false)
    expect(() => staffSearchReadsAccountRows([])).toThrow()
    expect(staffSearchReadsAccountRows(undefined, swap('internal/audit/staff_read.go', 'member_email, payload', 'member_email, NULL'))).toBe(false)
    expect(sentence('P2')).toContain('Every other member sees only their own')
    expect(sentence('P2')).toContain("ASComply's support staff can also read them")
  })

  it('accountEventsStayUntilWorkspaceDeleted', () => {
    const hits = auditLogDeletes()
    expect(hits.map(([f]) => f)).toEqual(['20261026120001_purge_tenant.sql'])
    expect(hits[0][1]).toMatch(/WHERE tenant_id = p_tenant_id$/)
    expect(hits[0][1]).not.toMatch(/interval|now\(\)/i)
    expect(auditLogDeletes([['a.sql', "DELETE FROM audit_log WHERE created_at < now() - interval '6 years';"]])).toHaveLength(1)
    expect(auditLogDeletes([['a.sql', 'delete from\n public.audit_log where 1=1;']])).toHaveLength(1)
    expect(auditLogDeletes([['a.sql', '-- DELETE FROM audit_log;\n/* DELETE FROM audit_log */']])).toHaveLength(0)
    expect(auditLogDeletes([['a.sql', 'DELETE FROM "public"."audit_log" WHERE created_at < now();']])).toHaveLength(1)
    expect(auditLogDeletes([['a.sql', 'TRUNCATE TABLE ONLY public.audit_log;']])).toHaveLength(1)
    expect(auditLogDeletes([['a.sql', 'CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log;']])).toHaveLength(0)
    expect(migrationUps().length).toBeGreaterThan(100)
    const go = auditLogGoDeletes()
    expect(go.scanned).toBeGreaterThan(300)
    expect(go.hits).toEqual(['internal/platform/db/reset.go'])
    expect(auditLogGoDeletes([['x.go', 'q := `DELETE FROM audit_log WHERE created_at < now()`']]).hits).toEqual(['x.go'])
    expect(auditLogGoDeletes([['x.go', 'const t = `TRUNCATE\n\tinvoices, audit_log,\n\tdocuments`']]).hits).toEqual(['x.go'])
    expect(auditLogGoDeletes([['x.go', 'q := `SELECT 1 FROM audit_log`']]).hits).toEqual([])
    expect(sentence('P3')).toContain('until the workspace is deleted')
    expect(sentence('P3')).not.toMatch(/\d|years/)
  })

  it('newDeviceMailAndErasure', () => {
    expect(newDeviceMailFacts()).toBe(true)
    const tpl = readFileSync(join(ROOT, 'internal/accountmail/new_device.html'), 'utf8')
    for (const [from, to] of [['{{.Device}}</td>', '</td>'], ['{{.IPValue}}', ''], ['{{.When}}</td>', '</td>']] as const) {
      expect(tpl).toContain(from)
      expect(newDeviceMailFacts(tpl.replace(from, to))).toBe(false)
    }
    expect(newDeviceMailFacts(undefined, undefined, swap('internal/accountevents/new_device.go', 'if !had || !inserted {', 'if false {'))).toBe(false)
    expect(newDeviceMailFacts(undefined, undefined, undefined, swap('internal/accountmail/sender.go', 'https://api.resend.com', 'https://mail.example.com'))).toBe(false)
    expect(newDeviceMailFacts(undefined, undefined, undefined, undefined, swap('internal/accountevents/mover.go', 'n > 0 && h.event == "account.signed_in"', 'n > 0 && h.event == "account.signed_out"'))).toBe(false)
    expect(newDeviceMailFacts(undefined, undefined, undefined, undefined, undefined, swap('cmd/worker/main.go', 'NewDeviceWorker{Pool: pool, Sender: nl.Sender,', 'NewDeviceWorker{Pool: pool, Sender: nil,'))).toBe(false)
    expect(eraseDeletesKnownDevices()).toBe(true)
    const del = 'DELETE FROM account_known_devices WHERE user_id::text = $1'
    expect(eraseDeletesKnownDevices(swap('internal/notifications/erase.go', del, 'SELECT 1'))).toBe(false)
    expect(eraseDeletesKnownDevices(undefined, swap('internal/notifications/erase_by_id.go', del, 'SELECT 1'))).toBe(false)
    expect(sentence('P4')).toContain('The first pair is recorded without an email')
    expect(sentence('P4')).toContain('a pair that is not on the list, we email you through Resend')
    expect(sentence('P4')).toContain('the browser, the operating system, the IP address and the time')
    expect(sentence('P4')).toContain('The erasure of your account deletes the list')
  })
})

describe('SECAUD-20-07: the readiness hold sentences state what the code does', () => {
  const swap = (rel: string, from: string | RegExp, to: string): string => {
    const src = readSource(rel)
    const out = src.replace(from, to)
    expect(out, `the planted edit missed ${rel}`).not.toBe(src)
    return out
  }
  const STORE = 'internal/readinesscheck/store.go'
  const GW = 'internal/gateway/readiness_check.go'

  it('readinessContactOnlyAtThePress reads the code', () => {
    expect(readinessContactOnlyAtThePress()).toBe(true)
    const inHold = swap(STORE, /(func \(s \*Store\) Hold\b[^\n]*\n)/, '$1\t_ = s.Contacts.ReadinessCheckTx(ctx, nil, "", "")\n')
    expect(readinessContactOnlyAtThePress(inHold), 'merge called in Hold').toBe(false)
    expect(readinessContactOnlyAtThePress(undefined, [readSource('internal/readinesscheck/handlers.go') + '\nfunc x() { s.Store.Contacts.ReadinessCheckTx() }\n']), 'merge in another file').toBe(false)
    expect(readinessContactOnlyAtThePress(undefined, undefined, [readSource(GW) + '\ntype ReadinessCheckSink interface{}\n']), 'gateway sink').toBe(false)
    expect(readinessContactOnlyAtThePress(undefined, undefined, [readSource(GW) + '\nvar u = "readiness-checks"\n']), 'gateway intake route').toBe(false)
  })

  it('readinessLinkWorksOnce reads the press', () => {
    expect(readinessLinkWorksOnce()).toBe(true)
    expect(readinessLinkWorksOnce(swap(STORE, 'AND expires_at > now()', ''))).toBe(false)
    expect(readinessLinkWorksOnce(swap(STORE, 'DELETE FROM readiness_check_requests WHERE token_hash = $1 AND', 'SELECT 1 FROM readiness_check_requests WHERE token_hash = $1 AND'))).toBe(false)
    const handlers = readSource('internal/readinesscheck/handlers.go')
    expect(readinessLinkWorksOnce(undefined, handlers + '\nfunc (s *Service) answerHeld2() { accountmail.RenderReadinessCheck(x) }\n')).toBe(false)
  })

  it('readinessHeldHours equals the mail hours and the page constant', () => {
    expect(readinessHeldHours()).toBe(24)
    expect(readinessHeldHours()).toBe(readinessConfirmMailHours())
    expect(READINESS_CONFIRM_HOURS).toBe(readinessHeldHours())
    expect(readinessHeldHours(swap(STORE, 'heldLife       = "24 hours"', 'heldLife       = "48 hours"'))).not.toBe(readinessConfirmMailHours())
    expect(() => readinessHeldHours(swap(STORE, "interval '`+heldLife+`'", "interval '24 hours'"))).toThrow()
  })

  it('readinessHeldColumns holds no file and no IP', () => {
    const cols = readinessHeldColumns()
    expect(cols).toContain('mail')
    expect(cols).toContain('email')
    expect(cols.filter((c) => /file_bytes|content|(^|_)ip(_|$)/i.test(c))).toEqual([])
    const planted = [...cols, 'ip']
    expect(planted.filter((c) => /file_bytes|content|(^|_)ip(_|$)/i.test(c))).toEqual(['ip'])
  })

  it('readinessHeldPurgedHourly reads the worker', () => {
    expect(readinessHeldPurgedHourly()).toBe(true)
    expect(readinessHeldPurgedHourly(swap('cmd/worker/main.go', /NewWorker\(time\.Hour, leader\.Lead\("readiness-request-purge"/, 'NewWorker(24*time.Hour, leader.Lead("readiness-request-purge"'))).toBe(false)
  })
})

describe('SECAUD-07-06: the page states the unconfirmed-account purge', () => {
  const swap = (rel: string, from: string | RegExp, to: string): string => {
    const src = readSource(rel)
    const out = src.replace(from, to)
    expect(out, `the planted edit missed ${rel}`).not.toBe(src)
    return out
  }
  const SENTENCE = (days: unknown): string =>
    `If you do not confirm your email address within ${days} days of the last confirmation or password-reset email, we delete the account.`

  it('the page quotes the age from the code constant, and a changed constant breaks the claim', () => {
    expect(html).toContain(SENTENCE(UNCONFIRMED_DAYS))
    expect(UNCONFIRMED_DAYS).toBe(unconfirmedPurgeDays())
    const changed = swap('internal/platform/db/account_state_read.go', /(?<head>UnconfirmedPurgeDays\s*=\s*)7\b/, '$<head>8')
    expect(unconfirmedPurgeDays(changed)).not.toBe(UNCONFIRMED_DAYS)
  })

  it('unconfirmedPurgeDays needs the hourly worker line', () => {
    expect(UNCONFIRMED_DAYS).toBe(7)
    expect(unconfirmedPurgeDays()).toBe(UNCONFIRMED_DAYS)
    const noLine = swap('cmd/worker/main.go', /leader\.Lead\("unconfirmed-purge",/, 'leader.Lead("unconfirmed-purge-x",')
    expect(() => unconfirmedPurgeDays(undefined, noLine)).toThrow()
  })

  it('U4 names the account deleted because nobody confirmed the address', () => {
    expect(html).toContain(
      'We delete that record when an ASComply account with that address is deleted, unless another account still holds the address or the account was deleted because nobody confirmed the address.',
    )
  })

  it('unconfirmedPurgeKeepsAddressData reads the purge task and fails on either erase call', () => {
    expect(() => readSource('internal/notifications/unconfirmed_purge.go')).not.toThrow()
    expect(unconfirmedPurgeKeepsAddressData()).toBe(true)
    const src = readSource('internal/notifications/unconfirmed_purge.go')
    expect(unconfirmedPurgeKeepsAddressData(src + '\nfunc x() { _ = EnqueueErasureByID(ctx, tx, rc, id) }\n')).toBe(false)
    expect(unconfirmedPurgeKeepsAddressData(src + '\nfunc x() { _ = EnqueueErasure(ctx, tx, rc, id) }\n')).toBe(false)
    expect(unconfirmedPurgeKeepsAddressData(src.replace(/auth\.purge_unconfirmed_account/g, 'x'))).toBe(false)
  })
})
