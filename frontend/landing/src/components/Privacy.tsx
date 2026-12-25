import { useEffect } from 'react'
import { CONSENT_TEXT } from './demoForm'
import { READINESS_CONSENT_TEXT } from '../readinessConsent'
import { MARKETING_CONSENT_TEXT } from './MarketingConsent'
import { PRODUCT_EMAIL_NOTICE } from './RegisterModal'
import { APP_NOTICE_BODY } from './CookieNotice'
import { CHAT_SCRIPT_HOST, HUBSPOT_CHAT_DOMAINS } from '../hubspotChat'
import { APP_HOSTNAMES, PRODUCTION_HOSTNAMES, SHARED_COOKIE_DOMAIN } from '../hubspot'
import { BLOG_BASE, LIBRARY_BASE } from '../sitePaths'

export const GA_RETENTION_MONTHS = 14
export const AI_PROVIDER_HOST = 'openrouter.ai'
// The production region; privacyCodeFacts reads it from deploy-prod.yml.
export const HOSTING_REGION = 'africa-south1'
// Pinned to accountmail.From (accountmailFrom in privacyCodeFacts.test.util.ts).
export const READINESS_MAIL_FROM = 'no-reply@ascomply.com'
export const READINESS_CONFIRM_HOURS = 24
export const PROSE_MAX_WIDTH = 720
export const PRIVACY_CONTACT = 'richy@ascomply.com'
export const ANALYTICS_DEFAULT_SENTENCE = 'Analytics is off unless you turn it on.'
// Pinned to the tenants_deletion_guard trigger (graceDays in privacyCodeFacts.test.util.ts).
export const DELETION_GRACE_DAYS = 30
// Pinned to StaffPurgeWait in internal/tenancy/staff_deletion.go (staffPurgeWaitHours in privacyCodeFacts.test.util.ts).
export const STAFF_PURGE_WAIT_HOURS = 48
// Cloud SQL backups and change log; the rule file records the source. Pinned by value (the infra repo is private).
export const BACKUP_DAYS = 7
// Bucket soft delete; the rule file records the source. Pinned by value.
export const FILE_RECOVERY_DAYS = 7
// Pinned to UnconfirmedPurgeDays (unconfirmedPurgeDays in privacyCodeFacts.test.util.ts).
export const UNCONFIRMED_DAYS = 7
// Pinned to actor.RemovedName (deletedMark in privacyCodeFacts.test.util.ts).
export const DELETED_MARK = '(deleted)'
// Each label is pinned to the app source that renders it (appLabels in privacyCodeFacts.test.util.ts).
export const APP_LABELS = {
  page: 'Your account',
  deleteAccount: 'Delete my account',
  settings: 'Settings',
  workspaceTab: 'Workspace',
  deleteWorkspace: 'Delete workspace',
} as const
// Pinned to EXPORT_COPY in the app (exportLabels in privacyCodeFacts.test.util.ts).
export const EXPORT_LABELS = { button: 'Download export', tick: 'I downloaded the export' } as const

const PAGE_TITLE = 'Privacy and cookies — ASComply Africa'

const H2 = { fontSize: 21, lineHeight: 1.3, letterSpacing: '-0.02em', fontWeight: 600, margin: '38px 0 12px' } as const
const P = { fontSize: 16, lineHeight: 1.65, color: 'var(--fg-2)', margin: '0 0 14px' } as const
const LIST = { ...P, paddingLeft: 22 } as const
const ITEM = { margin: '0 0 10px' } as const
// The v2 `a` rule sets no underline, so an unstyled link would not read as a link.
// overflowWrap lets the long gaoptout URL break instead of overhanging its column at 390px.
const LINK = { color: 'var(--action)', textDecoration: 'underline', overflowWrap: 'anywhere' } as const

const joinList = (items: readonly string[]): string => `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

export function Privacy() {
  // index.html carries one static title, written for the sales page.
  useEffect(() => {
    document.title = PAGE_TITLE
  }, [])

  return (
    <section style={{ borderBottom: '1px solid var(--line-1)' }}>
      <div data-testid="privacy-container" style={{ maxWidth: 1280, margin: '0 auto', padding: '88px 32px' }}>
        <div
          data-testid="privacy-prose"
          data-prose-max={PROSE_MAX_WIDTH}
          style={{ maxWidth: PROSE_MAX_WIDTH, margin: '0 auto' }}
        >
          <div className="eyebrow" style={{ marginBottom: 14 }}>
            PRIVACY &amp; COOKIES
          </div>
          <h1 style={{ fontSize: 38, lineHeight: 1.1, letterSpacing: '-0.03em', fontWeight: 600, margin: '0 0 18px' }}>
            Privacy and cookies
          </h1>

          <p style={P}>
            This page explains what happens to information about you when you use this site. It is written in plain
            English rather than legal language, and it describes what the site does today — not what it might do later.
            It is not legal advice, and we do not claim here that it satisfies any particular data-protection law.
          </p>
          <p style={P}>
            Three other companies receive information about your visit. Google serves the fonts this site is typeset
            in, and measures how the site is used if you have allowed analytics. HubSpot stores the answers you give
            if you book a demo, and runs our live chat and records the pages you visit if you have allowed analytics. Sentry receives a report when a page fails, and measures how long pages take to load.
            Your browser loads nothing on this site from, and sends nothing to, any other company.
          </p>

          <h2 style={H2}>Google Analytics</h2>
          <p style={P}>
            We use Google Analytics 4 to measure how people use this marketing site, our Feature Library, our Blog and the signed-in ASComply product — which pages get read, what
            visitors do next, and where the site is confusing. It runs only if you have allowed analytics.
          </p>
          <p style={P}>
            It runs on this public site, on our public Feature Library and on our public Blog. The signed-in ASComply product at {APP_HOSTNAMES[0]} runs Google Analytics too. If you have allowed
            analytics, it loads HubSpot's live chat and tracking code, as described under Live chat below.
          </p>
          <p style={P}>
            It is active on {PRODUCTION_HOSTNAMES[0]}, on our Feature Library at {PRODUCTION_HOSTNAMES[0]}{LIBRARY_BASE}, on our Blog at {PRODUCTION_HOSTNAMES[0]}{BLOG_BASE} and in the signed-in product at {APP_HOSTNAMES[0]}, and nowhere else. Our preview and test builds of this site, the Library and the Blog run the same code,
            but that code only measures on the live address, so those builds send Google nothing.
          </p>
          <p style={P}>
            The cookie notice in the signed-in product reads: <em>{APP_NOTICE_BODY}</em>
          </p>

          <h2 style={H2}>What Google receives</h2>
          <ul style={LIST}>
            <li style={ITEM}>which pages you viewed</li>
            <li style={ITEM}>where you arrived from</li>
            <li style={ITEM}>how far down a page you scrolled</li>
            <li style={ITEM}>when you opened the demo form</li>
            <li style={ITEM}>whether that form then succeeded or failed</li>
            <li style={ITEM}>that you sent the form to create an account</li>
            <li style={ITEM}>that you confirmed your email address</li>
            <li style={ITEM}>that you created a workspace in the signed-in product</li>
            <li style={ITEM}>each time a client, or your own company, is added in the signed-in product</li>
            <li style={ITEM}>each time an invoice is validated in the signed-in product</li>
            <li style={ITEM}>your device, browser and operating system, your screen size and your language</li>
            <li style={ITEM}>a randomly generated identifier that lets Google recognise the same browser on a later visit</li>
          </ul>

          <h2 style={H2}>What Google never receives</h2>
          <p style={P}>
            We never send Google your name, your email address, your company, or any answer you typed or chose in the
            demo form. The only details we attach ourselves are which button you used, which form it was, how far
            down you scrolled, and on the Library which feature or group you opened — the rest of the list above is collected by Google's own code. In the signed-in product we send only the kind of page you open, never an invoice number or a search you typed.
          </p>

          <h2 style={H2}>Cookies on your device</h2>
          <p style={P}>
            Google Analytics sets two cookies on your device. One is named _ga; the other starts _ga_ and ends in a code
            specific to our analytics property. Together they are what let Google tell a returning visit from a new one.
          </p>
          <p style={P}>
            These two are set by Google, not by our own code. They appear only once you have allowed analytics; until
            then your cookie list for this site holds neither of them. The only change our code ever makes to them is
            the instruction that deletes them, which is what choosing Reject does.
          </p>
          <p style={P}>
            If you have allowed analytics, HubSpot's code sets cookies of its own too. Four of them, __hstc, hubspotutk,
            __hssc and __hssrc, let HubSpot tell a returning visit from a new one and group your page views into
            visits. The fifth, messagesUtk, lets the chat recognise your browser and keep your conversation. Two more,
            hs-messages-is-open and hs-messages-hide-welcome-message, remember for a short while that you opened the
            chat or dismissed its welcome message. Choosing Reject deletes all seven. If HubSpot's code was running, it then sets one more, __hs_do_not_track, which
            tells it to send HubSpot nothing more. Choosing Accept later removes it.
          </p>
          <p style={P}>
            Your answer itself is stored on your device too, in a small cookie of our own named asc_consent. It holds
            whether you allowed analytics, when you chose, and which version of the record it is. It is set for{' '}
            {SHARED_COOKIE_DOMAIN}, so this site, our Feature Library at {PRODUCTION_HOSTNAMES[0]}{LIBRARY_BASE}, our Blog at {PRODUCTION_HOSTNAMES[0]}{BLOG_BASE} and the signed-in product at {APP_HOSTNAMES[0]} read the same answer. Your browser therefore
            sends it with each request to our {SHARED_COOKIE_DOMAIN} addresses; our servers do not read it. It is what
            stops the cookie notice asking you again on every visit, and, apart from the deletions described above and
            the invite link's token, which is kept in this tab's session storage on the invite page only and cleared
            when the tab closes, it is the only thing our own code writes when you choose Reject.
          </p>

          <h2 style={H2}>Where the data goes</h2>
          <p style={P}>
            If you have allowed analytics, your visit is collected through one of Google's regional collection
            endpoints — from this site, region1.google-analytics.com. Google LLC then processes and stores that data,
            including in the United States.
          </p>
          <p style={P}>
            Using this site therefore transfers information about your visit outside Nigeria and outside the EEA.
          </p>

          <h2 style={H2}>How long it is kept</h2>
          <p style={P}>
            Google deletes the underlying record of your visit after {GA_RETENTION_MONTHS} months.
          </p>

          <h2 style={H2}>How long deleted data lasts</h2>
          <p style={P}>
            This section covers the main copies in our own systems. It says how long they last after an account or a
            workspace is deleted.
          </p>
          <p style={P}>
            When an admin deletes a workspace, it and everything in it stay for {DELETION_GRACE_DAYS} days, or for at
            least {STAFF_PURGE_WAIT_HOURS} hours if a member of our staff starts the deletion sooner. Then our server
            deletes them.
          </p>
          <p style={P}>
            Database backups: our database keeps backups, and a log of recent changes, for {BACKUP_DAYS} days. Data that
            has been deleted can stay in a backup for up to {BACKUP_DAYS} more days.
          </p>
          <p style={P}>
            Stored files: the storage that holds uploaded documents keeps a deleted file for {FILE_RECOVERY_DAYS} days
            before it is gone for good. A file can stay in storage for up to {FILE_RECOVERY_DAYS} more days after it is
            deleted.
          </p>
          <p style={P}>
            Sign-in record: our sign-in service writes a record when an account is deleted. The record includes the email
            address of the account. We have set no time after which it is removed.
          </p>
          <p style={P}>
            Staff log: our staff action log keeps one entry for the deletion of a workspace: the workspace identifier, the
            date the deletion was due, and the number of members and files removed. That entry is not deleted.
          </p>

          <h2 style={H2}>What it is not used for</h2>
          <p style={P}>
            We have Google Signals turned off, so none of this is joined to Google advertising profiles or used to
            follow you between your devices. We run no advertising network on this site, and nothing here sets an
            advertising cookie.
          </p>

          <h2 style={H2}>The Feature Library</h2>
          <p style={P}>
            Our Feature Library at {PRODUCTION_HOSTNAMES[0]}{LIBRARY_BASE} follows this policy too. One analytics choice covers this
            site and the Library: whatever you choose on either applies to both, and the other does not ask you again.
            Cookie choices, at the foot of this site's pages and in the Library's sidebar menu, brings the notice back
            on either, and a change made there applies to both.
          </p>
          <p style={P}>
            If you allow analytics there, Google Analytics measures the Library in the same way and under the same
            property. Google also receives each Library page you view, when you choose Book the Demo, when you start
            the tour, and when you choose Open in Platform, with the feature or group it was for. The Library shares
            the _ga cookies with this site, so Google can tell that a visit to both came from the same browser.
            Choosing Reject on either site deletes those shared _ga cookies. If analytics was running, though,
            Google's script is still loaded into any of our pages you have open, and until you reload them it can send
            measurements of its own and re-create those cookies.
          </p>
          <p style={P}>
            If you have allowed analytics, the Library shows HubSpot's live chat, which loads only after you choose
            Accept, sends HubSpot, about its own pages, what is described under Live chat below, and is removed, with
            HubSpot's cookies, when you choose Reject on any of our sites. The Library is typeset in the same Google fonts. When a
            Library page fails, your browser sends Sentry a report as described below; the Library does not send Sentry
            how long its pages take to load.
          </p>

          <h2 style={H2}>The Blog and its newsletter</h2>
          <p style={P}>
            Our Blog at {PRODUCTION_HOSTNAMES[0]}{BLOG_BASE} follows this policy too. One analytics choice covers this site, the Feature
            Library and the Blog: whatever you choose on any of them applies to all three. Cookie choices, at the foot
            of this site's pages and in the Library's and the Blog's sidebar menu, brings the notice back, and a change made there applies to all three. If
            you allow analytics, Google Analytics measures the Blog in the same way and under the same property, and
            Google receives each Blog page you view and when you choose Book the Demo. The Blog shares the _ga cookies with this site and the Library.
            Choosing Reject on any of them deletes those shared _ga cookies. If analytics was running, though, Google's
            script is still loaded into any of our pages you have open, and until you reload them it can send
            measurements of its own and re-create those cookies. The Blog is typeset in the same Google fonts. When a
            Blog page fails, your browser sends Sentry a report as described below.
          </p>
          <p style={P}>
            If you have allowed analytics, the Blog shows HubSpot's live chat, which loads only after you choose Accept,
            sends HubSpot, about its own pages, what is described under Live chat below, and is removed, with HubSpot's
            cookies, when you choose Reject on any of our sites.
          </p>
          <p style={P}>
            The Blog has a newsletter sign-up. You give us your work email address, the topics you want and how often
            you want to hear from us. Nothing is kept for good until you confirm. We first hold your request on our own
            server with a one-time link, and we send the link to your address in a confirmation email. Resend, the
            service we use to send email, receives your address to deliver that email. A request you do not confirm
            within 48 hours expires, and its link stops working.
          </p>
          <p style={P}>
            When you click the link, we store your email address, your topics, how often you want to hear from us and
            the time you confirmed, on our own server. We also add you to our Blog list in Resend, with the same three
            details. Nothing from the newsletter goes to HubSpot. We send the newsletter by hand, and we follow the
            frequency you chose.
          </p>
          <p style={P}>
            To change your topics or how often you hear from us, sign up again with the new choices. Every newsletter email we
            send you carries a one-click unsubscribe link from Resend. To have your details deleted from our server and from
            Resend, email{' '}
            <a href={`mailto:${PRIVACY_CONTACT}`} className="ios-link" style={LINK}>
              {PRIVACY_CONTACT}
            </a>{' '}
            and we will act on it.
          </p>

          <h2 style={H2}>Google Fonts</h2>
          <p style={P}>
            Google also serves the fonts this site is typeset in. Loading a font tells Google your IP address and which
            site asked for it.
          </p>
          <p style={P}>
            This happens on every page of this site, every time, whatever you decide about analytics. It is not behind
            the analytics switch and it is not behind any consent check, and none of the controls further down stops
            it. Sentry's error and performance reports, described below, are the only other flow on this site with no
            consent gate.
          </p>

          <h2 style={H2}>If you book a demo</h2>
          <p style={P}>
            Booking a demo sends your answers to HubSpot, the customer-relationship system we use to keep track of who
            has asked for one.
          </p>
          <p style={P}>
            When you submit the form, your browser sends HubSpot exactly this: your first and last name — split from the
            single full name you typed — your work email, your company, and, unless you cleared them, your role, your
            taxpayer size and your monthly invoice volume. Anything left empty is not sent at all, neither as a blank
            value nor as an empty field.
          </p>
          <p style={P}>
            The three optional questions come with an answer already selected when the form opens, so unless you change
            them, the pre-selected answer is what gets sent.
          </p>
          <p style={P}>
            Right after you submit, our own server queues the same details for HubSpot (your first and last name, your
            work email, your company and a tag, “demo request”) and tries again if HubSpot cannot be reached.
          </p>
          <p style={P}>
            The sentence you tick before submitting is stored alongside your details, word for word: “{CONSENT_TEXT}”
            Ticking it does not add you to a marketing list — the record says only that you agreed to be contacted about
            this demo request.
          </p>
          <p style={P}>
            The form also has a separate marketing box. If you tick it, its sentence is stored on our own server, word
            for word, with the time you submitted the form: “{MARKETING_CONSENT_TEXT}”
          </p>
          <p style={P}>
            Resend is the service we use to send email. A ticked marketing box, or a confirmed readiness check with the same
            email address, sends your email address and your first and last name to Resend. If the marketing box is not
            ticked and no readiness check was confirmed with that address, Resend never receives them from a demo request.
          </p>
          <p style={P}>HubSpot holds what it receives from you on their EU servers.</p>
          <p style={P}>
            The form carries your answers and nothing else: it does not send HubSpot the pages you visited or HubSpot's
            tracking cookie. What HubSpot's own code records when you allow analytics is described under Live chat
            below.
          </p>

          <h2 style={H2}>Live chat</h2>
          <p style={P}>
            If you have allowed analytics, {PRODUCTION_HOSTNAMES[0]}, our Feature Library at {PRODUCTION_HOSTNAMES[0]}{LIBRARY_BASE} and our Blog at {PRODUCTION_HOSTNAMES[0]}{BLOG_BASE} show
            HubSpot's live chat, so that you can write to us from any page. Its code loads from {CHAT_SCRIPT_HOST} only after you choose Accept. Before you choose, or
            if you choose Reject, HubSpot's chat and tracking code does not load. Our preview and test builds never load
            it.
          </p>
          <p style={P}>
            Whatever you type into the chat, including any name or email address you give there, goes to HubSpot, where
            we read it and reply. HubSpot's code also records which pages of those sites you open, the address you arrived
            from, your screen size and language, and a fingerprint it computes from your browser, under a randomly
            generated identifier kept in its cookies. It sends all of this to HubSpot addresses at{' '}
            {joinList(HUBSPOT_CHAT_DOMAINS)}.
          </p>
          <p style={P}>
            In the signed-in ASComply product at {APP_HOSTNAMES[0]}, the chat loads the same way, only if you have allowed analytics. There it also tells HubSpot the email address of the account you are
            signed in with, so that we know who is writing to us. HubSpot files the screens of the product you open, and anything you type into the chat, under a contact record with that address. Cookie
            choices, at the foot of the product's sidebar, brings the cookie notice back. Signing out removes the chat from the page and deletes HubSpot's cookies, so the next person to use your browser
            does not see your conversation.
          </p>
          <p style={P}>
            Choosing Reject removes the chat from the page, deletes HubSpot's cookies and tells HubSpot's code to send
            nothing more. The code itself stays loaded in any of our pages you have open until you reload them.
          </p>

          <h2 style={H2}>If you create an account</h2>
          <p style={P}>
            When you create an account, Resend receives your email address at once, because it delivers the verification
            email we send you. Nothing else goes to Resend, and nothing at all goes to HubSpot, until you have verified
            your email address.
          </p>
          <p style={P}>
            After you verify your email address, our own server sends HubSpot your email address, your first and last
            name, your workspace name, filed in HubSpot as your company, and a tag, “registered”, that marks you as a
            registered user.
          </p>
          <p style={P}>
            Every verified registrant becomes a contact in Resend, so that we can send you product and service email. Resend
            receives your email address and your first and last name. Only a ticked marketing box, or the ticked box of a
            confirmed readiness check with the same email address, makes you eligible for marketing email; with neither box
            ticked, Resend holds you for product and service email only.
          </p>
          <p style={P}>The registration form tells you about that email: “{PRODUCT_EMAIL_NOTICE}”</p>
          <p style={P}>
            The registration form has the same separate marketing box. Its sentence is stored on our own server, word for
            word, with the time you submitted the form: “{MARKETING_CONSENT_TEXT}”
          </p>
          <p style={P}>
            If you do not confirm your email address within {UNCONFIRMED_DAYS} days of the last confirmation or
            password-reset email, we delete the account.
          </p>
          <p style={P}>
            Each time someone signs in to your account through the sign-in form, fails to sign in with a wrong password, is
            blocked after too many attempts, signs out, or asks for or completes a password reset, our own server records
            it in the audit log of your workspace, with the IP address and the browser and operating system.
          </p>
          <p style={P}>
            Your workspace's admins see these records for every member. Every other member sees only their own.
            ASComply's support staff can also read them.
          </p>
          <p style={P}>
            These records stay with the audit log, which keeps every record until the workspace is deleted.
          </p>
          <p style={P}>
            Our own server also keeps the list of browser and operating-system pairs your account has signed in with.
            The first pair is recorded without an email. When you later sign in with a pair that is not on the list, we
            email you through Resend; that email carries the browser, the operating system, the IP address and the time.
            The erasure of your account deletes the list.
          </p>
          <p style={P}>
            When someone creates a workspace or accepts an invitation to one, the audit log of that workspace records it
            with the IP address and the browser and operating system of that request. Every member who reads the
            workspace-wide entries of the audit log sees the workspace and invitation records, but only your workspace's
            admins, and the member a record is about when that member can read the workspace-wide entries, see its IP
            address and browser and operating system. ASComply's support staff can also read them.
          </p>
          <p style={P}>
            You can delete your account yourself. Open {APP_LABELS.page}, from your name at the foot of the sidebar, and
            choose {APP_LABELS.deleteAccount}.
          </p>
          <p style={P}>
            If another member is still active in your workspace, your place in it ends at once and we queue the erasure
            of your records.
          </p>
          <p style={P}>
            The erasure deletes your sign-in account. Our own server also asks HubSpot to delete your contact
            permanently, together with the deals filed under it, and asks Resend to delete your contact. It deletes the
            copies of your registration and demo details that our own server holds under your email address, and it ends
            your subscription to the Blog newsletter if that address has one.
          </p>
          <p style={P}>
            Your name stays in the audit log and in the history of each invoice of your workspace, the record of who did
            what, with {DELETED_MARK} after it. If we never held a name for you, the history says Deleted member. Your
            membership record keeps your name and drops your email address.
          </p>
          <p style={P}>
            An admin can delete the whole workspace. In {APP_LABELS.settings}, under {APP_LABELS.workspaceTab}, the admin
            chooses {APP_LABELS.deleteWorkspace} and types the workspace name to confirm.
          </p>
          <p style={P}>
            In the dialog that opens, {EXPORT_LABELS.button} starts the download of one ZIP file, and the admin ticks “
            {EXPORT_LABELS.tick}” before the deletion can be confirmed. The ZIP holds the evidence bundle of every company
            in the workspace over all time, every original uploaded document and the audit log. While the workspace is
            locked, the notice offers the admin {EXPORT_LABELS.button} again.
          </p>
          <p style={P}>
            The workspace is then locked for {DELETION_GRACE_DAYS} days. Nobody can create or change anything in it.
            While it is locked, a member cannot delete their own account. Members see the date it will be deleted and can sign out. Any admin can cancel the deletion until it starts. It starts when the{' '}
            {DELETION_GRACE_DAYS} days end, or earlier if a member of our staff starts it, which they can do from{' '}
            {STAFF_PURGE_WAIT_HOURS} hours after the deletion was requested. A staff member who requested the deletion
            cannot start it. Then our server deletes every invoice, file and member of the workspace, and
            erases the records of each member still in it, as described above.
          </p>
          <p style={P}>
            If you are the only active member of a workspace, deleting your account deletes the workspace instead. Your
            account then goes when the workspace is deleted, not at once.
          </p>

          <h2 style={H2}>If you upload invoice documents</h2>
          <p style={P}>
            This section is separate from the analytics and the demo form above. It is about documents you choose to
            upload to the signed-in ASComply product. When you upload an invoice document, our server sends its content to
            an AI provider so that the invoice can be read. That content is the text of the document, or page images when a
            scanned PDF has no text. For a spreadsheet, it is the column headings and the first few rows.
          </p>
          <p style={P}>
            The provider is OpenRouter ({AI_PROVIDER_HOST}). It passes each request to an AI model made by Google (the
            Gemini model, not Google Analytics) or by TypeSafe. Your browser sends the document to our server only; our
            server makes the call to OpenRouter. What OpenRouter, Google and TypeSafe do with what they receive is set by
            their own terms.
          </p>

          <h2 style={H2}>If you run the readiness check</h2>
          <p style={P}>
            This section is about the free readiness check, where you give an email address and a file. The check sends
            the file's content to an AI provider so that the file can be read. The provider is OpenRouter (
            {AI_PROVIDER_HOST}). It passes each request to an AI model made by Google (the Gemini model, not Google
            Analytics) or by TypeSafe. What OpenRouter, Google and TypeSafe do with what they receive is set by their own
            terms.
          </p>
          <p style={P}>
            Our server reads the file in memory and keeps no copy. What we keep about a confirmed check is a summary:
            your email address, the file type, the number of rows, the ids of the failed rules and the time. It is not
            the file and not your IP address. To count checks per network, we keep a hash of your network's IP address,
            not the address itself.
          </p>
          <p style={P}>
            Until you confirm your address, we keep your email address and the results on our own server, not the file;
            we delete them when you confirm, or within an hour after the link expires.
          </p>
          <p style={P}>
            We first email the address a link that works once and expires in {READINESS_CONFIRM_HOURS} hours. The
            results email goes only after the link is pressed, from {READINESS_MAIL_FROM} through Resend. It carries the
            invoice amounts and the buyer details read from the file.
          </p>
          <p style={P}>
            Only after you confirm does your email address become a HubSpot contact tagged “readiness check”, with a
            deal. We record the sentence you ticked, word for word: “{READINESS_CONSENT_TEXT}” Ticking the box also adds you to our marketing email in Resend. You can unsubscribe from any email. The summary
            rows, and any results still waiting for confirmation, are deleted when an ASComply account with that address
            is deleted, unless another account still holds the address.
          </p>

          <h2 style={H2}>Unsubscribing from marketing email</h2>
          <p style={P}>
            Every email we send from our own templates ends with a link to unsubscribe from marketing email. That covers
            account emails, sign-in alerts, invitations, workspace deletion notices, blog confirmations and readiness
            check confirmations and results. The link opens a page on our server with one button, Unsubscribe. Opening the page changes
            nothing. If a link cannot carry its code, the page it opens asks you to email {PRIVACY_CONTACT}, and we
            unsubscribe you.
          </p>
          <p style={P}>
            Pressing the button stops all marketing email to that address. We record the unsubscribe on our own server.
            When Resend holds the address as a contact, we also opt it out of our marketing email there. While we hold
            that record, no later form, demo request or readiness check opts the address back in.
          </p>
          <p style={P}>
            You will still get email about your account and your own requests, such as password resets, sign-in alerts
            and readiness check results. The blog newsletter has its own unsubscribe link.
          </p>
          <p style={P}>
            To make each link work, we keep a random code on our own server for each address we email and for each
            address entered in the create-an-account form. We delete that record when an ASComply account with that
            address is deleted, unless another account still holds the address or the account was deleted because nobody confirmed the address.
          </p>

          <h2 style={H2}>If you ask for an explanation</h2>
          <p style={P}>
            This is also about the signed-in ASComply product. When you click Explain on a rule that an invoice breaks,
            our server sends that invoice's details and the rule's result to the same AI provider, so that it can explain
            the problem in plain words and suggest a correction. Nothing is sent until you click Explain, and a suggested
            correction is saved only when you accept it.
          </p>

          <h2 style={H2}>Where the product stores your data</h2>
          <p style={P}>
            The signed-in ASComply product stores your account, your workspace's data and the documents you upload on
            Google Cloud, in its South Africa region ({HOSTING_REGION}, Johannesburg).
          </p>

          <h2 style={H2}>Error and performance monitoring</h2>
          <p style={P}>
            We use Sentry to find out when something breaks or runs slowly. When a page on this site or in the signed-in
            ASComply product shows an error, your browser sends Sentry a report. Each page you open also sends Sentry
            how long it took to load. These reports say what went wrong or how long it took, which page it happened on
            (the address without anything after a '?'), and your browser, operating system and device type. This
            happens on every visit to the live site, whatever you chose on the cookie notice. It is how we keep the
            site working. It is not analytics, and it is not used to measure how you use the site. Sentry does not
            store your IP address. It sets no cookies and writes nothing to your browser's storage. It never receives
            what you type into the demo form. When signing in, signing up, resetting a password or keeping you signed in fails on our side, our sign-in service sends Sentry a report that may include the email address of the account involved. Sentry stores these reports in the EU. Our preview and test builds send
            Sentry nothing.
          </p>

          <h2 style={H2}>How to stop being measured</h2>
          <p style={P}>
            <strong>{ANALYTICS_DEFAULT_SENTENCE}</strong> The cookie notice on this site is where you choose: Accept
            allows Google Analytics and the HubSpot live chat, Reject leaves both off. You can change your answer whenever you like: Cookie
            choices, at the foot of every page, brings the notice back with the setting you last chose. If you choose
            Reject after having accepted earlier, we delete the _ga cookies described above and our own code sends
            Google nothing more. If analytics was running, though, Google's script is still loaded into the page you
            are on, and until you reload it can send measurements of its own and re-create the _ga cookies we just
            deleted, so reload the page to clear that out too — and nothing already sent can be taken back. The four
            options below work whatever you choose here.
          </p>
          <ol style={LIST}>
            <li style={ITEM}>
              <strong>Block or clear cookies for this site.</strong> Your browser's own site settings can delete the _ga
              cookies and stop new ones being issued. That breaks the thread between your visits: Google can no longer
              tell that today's visit and last week's came from the same browser. If you have not allowed analytics, Google
              is not measuring you at all, so there is nothing here to stop. If you have allowed analytics, it does not
              stop the measurement itself — the Google Analytics code still runs, and Google still receives the page you
              are on and the IP address your request comes from.
            </li>
            <li style={ITEM}>
              <strong>Install Google's own opt-out add-on.</strong> Google publishes a browser add-on at{' '}
              <a href="https://tools.google.com/dlpage/gaoptout" className="ios-link" style={LINK}>
                https://tools.google.com/dlpage/gaoptout
              </a>{' '}
              that stops Google Analytics from sending anything, on this site and on every other site that uses it.
              Google lists it for Chrome, Firefox, Safari and Microsoft Edge on the desktop; there is no version for a
              phone browser. It does not affect the fonts and it does not affect the demo form.
            </li>
            <li style={ITEM}>
              <strong>Block googletagmanager.com with a content blocker.</strong> If that host never loads, the
              analytics code never arrives and nothing is sent. This is the most complete of the three browser
              controls: it stops the
              measurement before it starts. It does not stop the fonts, which come from a different Google host, and it
              does not stop the demo form.
            </li>
            <li style={ITEM}>
              <strong>Write to us.</strong> Email{' '}
              <a href={`mailto:${PRIVACY_CONTACT}`} className="ios-link" style={LINK}>
                {PRIVACY_CONTACT}
              </a>{' '}
              and tell us what you want done, and we will act on it. That works also if you cannot sign in to an account, or never had one. If you can sign in, you can delete your account
              yourself: open {APP_LABELS.page}, from your name at the foot of the sidebar, and choose{' '}
              {APP_LABELS.deleteAccount}. If you have registered or booked a demo, the
              records we hold are in HubSpot, in Resend and on our own server, and we can delete them. When signing in, signing up, resetting a password or keeping you signed in fails on our side, a Sentry error report may also hold the email address of the account involved. Analytics data sits with Google under an identifier that is not tied to your
              name, so tell us as much as you can about when you visited.
            </li>
          </ol>
          <p style={P}>
            None of the four stops Google Fonts. That request goes out on every page of this site whatever else you do;
            only a content blocker aimed at fonts.googleapis.com will stop it.
          </p>

          <h2 style={H2}>Getting in touch</h2>
          <p style={P}>
            For anything on this page — a question, a correction, or a request about your own data — email{' '}
            <a href={`mailto:${PRIVACY_CONTACT}`} className="ios-link" style={LINK}>
              {PRIVACY_CONTACT}
            </a>
            . A person at ASComply Africa reads that address.
          </p>
        </div>
      </div>
    </section>
  )
}
