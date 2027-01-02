# Visual site studio — 2026-11-07

## Feature cards, plans, social links, stats and FAQ inside panels — 2027-01-02

The local block picker now supports 32 types. Feature cards expose the
existing read-more link. Social rows support a single email address without
headers or the usual panel URL rules. The checklist projects social links
and ignores plan actions without a visible plan name or label. Highlighted
plans present authored text only. No catalog, payment or schema changes.
Export and replace the new local types before returning to an older editor.

22 panel tests and container TypeScript passed. React Doctor analyzed
three files with zero errors and six warnings (complexity, list keys and
effect fetching). Authenticated Chromium on mobocom-app:3000 verified all
15 combinations via PostgreSQL draft reads and previews, sibling isolation,
card and plan destinations, email links, and FAQ keyboard open and close.
Six scoped axe and overflow checks passed at 390 and 1440px. Temporary
data was removed. No email was sent or visitor design published.

## Local gallery and carousel controls — 2027-01-02

Tabs, slide decks and accordion entries support 27 local block types.
The photo lists use CoverField in the local inspector and preserve focus
and mask choices per photo. Only the carousel exposes a separate destination.
Filtered collections retain both localized captions and groups. No new
model, permission or storage owner. Convert or remove these local blocks
before returning to a version that rejects them.

23 focused panel tests passed. The transfer fixture covers 16 image slots
across visible and dormant entries. Container TypeScript passed. React
Doctor analyzed both changed components with zero errors and five warnings
in inspector.tsx (complexity, list keys and effect fetching). The invalid
JSON textarea and reset button now have separate labels.

Authenticated Chromium with PostgreSQL on mobocom-app:3000 passed all
nine insertions, draft reads, sibling isolation, localized placeholder
and native image decoding. The filtered collection handled keyboard
selection, open, Escape and focus restoration in every mode. Six scoped
axe and overflow checks passed at 390 and 1440px. Browser4 covers tabs,
browser5 covers slides and accordion after a Next development restart.
The earlier forced eager loading in the test was removed. The final runs
fail on hydration errors. Fixtures were removed. The checks used local
image URLs, without library uploads, external loading or public activation.

## Comparisons, testimonials, teams and logos inside panels — 2027-01-02

The local picker offers 24 types. Image transfer visits the same explicit
slots in local and page widgets, including dormant entries. Keep ordinary
links separate. The publication checklist reads image and link slots.

Authenticated Chromium on mobocom-app port 3000 verified all four widgets
in tabs, slides and accordion entries, including PostgreSQL draft reads,
sibling isolation and preview references. After fixing 316px of overflow in
the image inspector, all six scoped axe and width checks passed at 390 and
1440px. The temporary fixtures were removed. External image loading and
visitor publication were outside this check. See var/studio-panel-media.json.
No migration. Export and convert these local blocks before downgrading.

## Steps, timelines and comparisons inside panels — 2027-01-02

Local blocks support 20 choices across tabs, slides and accordion entries.
The new three types reuse native editors and renderer. Item validation
restricts each local list to the fields it displays. It preserves top-level
behavior and drops hidden link, image and template keys. Existing per-entry
and document limits still apply. Avoid downgrading while designs still
contain the new local types. Export a backup and replace those uses first.

On 459b348e27e3 TypeScript passed and React Doctor completed the affected
component with no diagnostics. Locally all 21 panel tests passed including
library reuse, detachment, sibling isolation, row limits and hidden links.
Chromium found 4.12 contrast on row numbers. The only source change in
61d82f61777b applied the normal text token to nested item numbers.
Authenticated Chromium saved three temporary layouts on mobocom-app port
3000 and verified all nine insertion and edit combinations through real
draft reads and live preview. The sibling entry remained unchanged.
Scoped editor axe checks and horizontal overflow checks passed in each
mode at 390 and 1440 px. Fixtures removed. See var/studio-panel-lists.json
and var/studio-repeat-lists-browser2.log. Published visitor routes and
additional browser engines were outside this run.

## Private media history defaults — 2027-01-02

Both /music/history and /cinema/history keep the live section, login and
history queries in the owner route. The MediaShell design places the native
content once. The empty preview uses the section appearance without mounting
account controls, navigation or real history. Both routes bypass guest page
caching. Only general rules are accepted. Existing music.manage and
cinema.manage permissions apply independently alongside the builder guards.

Candidate cd6a11010d75 passed the eight cache tests and the connected
site-identity-homepages PostgreSQL scenario. Checks include disabled modules,
rejected entry conditions, missing section permission, active edits and
withdrawal. Two browser runs exposed a last-played hydration error on the
native and designed Music pages. Server UTC and browser local time differed.
The final change passes a serialized initial label to the track list and
renders viewer-local time after hydration.

On fef2aea4a6ba Chromium verified guest login redirects, the empty inert
previews with forged sample IDs, separate signed-in histories at 390 and
1440 px, personal controls, noindex, local last-played time and withdrawal.
Four scoped Admin axe checks passed. The run used temporary local media
and two accounts including an America/New_York browser. The test removed
its fixtures. See var/studio-media-history.json and
var/studio-repeat-history-final2.log. TypeScript passed. React Doctor
completed nine components with zero errors and sixteen warnings including
complexity, dialog and meter patterns. The registry matches 85 inventory
entries. This run covers the two new destinations only. No playback or
clearing action was triggered. Other engines and devices remain open.

To roll back, withdraw the two templates before reverting their registry
entries. Keep all history and stored design documents.

## Saved viewport interval previews — 2027-01-02

The existing kit bounds now drive live width shortcuts, page comparison
and linked style samples. A shared helper lists distinct adjacent pixels
at both ends, including one-pixel ranges. Editing a preset keeps its order.
Other edits and removals wait until that row is saved or cancelled.
Changing the kit through an import resets an unfinished interval edit.

On candidate 3c0ab12c97ab, authenticated Chromium used a temporary layout
on mobocom-app port 3000 with browser-only kit and style history fixtures.
It checked overlapping names, 240 and 2560 px extremes, independent style
samples, editing order and no additional builder writes or preview reloads
on width changes. Saved and private draft frames matched at 540, 541, 950
and 951 px in 390 and 1440 px windows. Scoped axe checks passed on the
width controls. The fixture was removed and the real kit was unchanged.
Six kit checks, PostgreSQL history with a simulated audit failure and
TypeScript passed. React Doctor analyzed eight components with ten warnings
and no errors. Other engines and physical devices remain open.
Revert this change to remove the shortcuts without altering stored designs.

## Public Community posts and Prompt Master templates — 2027-01-02

The two public detail surfaces support an independent general layout, exact
IDs, exclusions and search. Existing section permissions apply on publication
and live edits. Community keeps the interactive post, sidebar and comments on
the live route. Only visible public posts by active members with valid public
handles are eligible. The inert guest preview skips shared item cards, the
sidebar and interactive controls, disables feed prefetch and never provisions
author profiles. It filters comments by public author availability. Dynamic
fields are title, author and URL.

Prompt Master retains its audience and purchase checks. Only published
templates with no audience restriction are selectable. The preview verifies
both slug and ID, uses the canonical guest paywall projection and omits
purchase, copy, library sync and personal actions. Dynamic bindings receive
only title, summary, category and URL. A withdrawn record falls back to the
editable no-sample canvas. Clear the defaults and withdraw exact rules to
restore both native layouts. No migration or financial state change.

On `mobocom-app:3000`, Chromium checked both destinations at 390 and 1440 px
with a synthetic authenticated designer, exact and general rules, exclusions,
nonmatches, restoration and four scoped Admin axe checks. The first run
recorded 16 public observations on 3d686eada3d7. Community was checked again
on d11800862100 after disabling preview prefetch. Both runs removed their
fixtures. Receipts are `var/studio-post-prompt.json` and
`var/studio-repeat-post-{browser,final-browser}.log`. Two domain cases,
isolated PostgreSQL, final type checking and nine digital pricing scenarios
passed. React Doctor reported zero errors and 17 warnings across nine files
before the link change.

## Business profiles and private activity — 2027-01-02

The existing Businesses directory keeps its separate design. The two new
surfaces require `businesses.manage` for publication and edits to a live
document. Both rely on Businesses and Reviews being available. The profile
picker reuses the published status and active seller constraints. The reserved
`activity` path is excluded. Preview rechecks the selected ID against the
guest result. Only title, canonical route, category and excerpt are bound.
The owner still renders the reviews and controls, with account-specific
controls and forms omitted in preview.

The activity layout accepts only general rules. The preview always renders
the inert guest prompt. Requests, proofs and reports remain in the private
owner component. The guest page cache skips this route even with a broad
Businesses prefix. Clearing the defaults and withdrawing individual profile
rules restores the original presentation without a migration.

On `mobocom-app:3000` the isolated PostgreSQL suite covered default and
exact publication, seller suspension, disabled module, reserved slug,
permission checks and withdrawal. Three targeted domain cases and TypeScript
passed. React Doctor completed ten files with zero errors and 14 warnings.
Chromium on the same source recorded eight profile and four activity checks
at 390 and 1440 px, guest previews, four scoped Admin axe checks and two
accounts with mutually private requests. The first activity runs reached
profile completion and a development reload. The activity-only retry used
complete synthetic accounts and finished cleanup. No proof uploads or real
reviews were submitted. See `var/studio-business-surfaces.json`,
`var/studio-repeat-business-final-browser.log` and
`var/studio-repeat-business-activity.log`.

## Public member profiles — 2027-01-02

The member-profile surface uses the existing Community page and Identity
user ID. Only the guest projection of an existing public handle is selectable.
The picker reads active, unerased members in batches and checks stored privacy
before counting results. A rename follows the same ID. The preview rechecks
the ID and uses guest activity with inert controls. It omits suggested users,
pinned cards and the Forum tab to avoid provisioning profiles or using the
editor's own permissions. Dynamic bindings receive only the name and URL.

Community retains the profile markup, tabs, posts and all authorization.
Blocked relationships, private profiles, hidden collections and the Forum tab
keep their native layout. Published writes require `community.moderate` in
addition to the existing builder guards. To withdraw, clear the destination
default and unpublish any matching individual rules. No schema changes.

The isolated PostgreSQL homepage scenario checked publication permissions,
username reuse, access changes, malformed privacy and inactive accounts.
Container TypeScript passed. React Doctor completed six files with zero
errors and 15 warnings, mainly complexity and existing Admin patterns.
After an interrupted run, the verified fixture was removed and the full
Chromium scenario finished on localhost:3000 with 11 guest checks, including
exact publication at 390 and 1440 px, exclusion, withdrawal and restoration.
The authorized preview excluded the followers-only sentinel, made no profile
feed request and left the profile count unchanged. The two scoped Admin axe
checks passed. See `var/studio-member-profile.json` and
`var/studio-repeat-members-recovery.log`. The rerun removed its own fixture.

## Forum archives for games, software and studios — 2027-01-01

The existing Forum surface registry now separates three types of related
archives. Each uses its own default and numeric entry rules. The record key
is the subject ID within that type. Public sample paths use the numeric ID,
even when the subject has a slug. The Forum owner keeps kind, pagination,
guest visibility, canonical URLs and the new-topic link. Only the linked
archive accepts this layout. A preview makes the archive controls inert.

The sample query applies public access and publication filters before
limiting the result. Studio samples require a visible work in an open catalog.
Two focused cases passed. Connected PostgreSQL exercised all three subjects,
Forum permissions, matching overrides and defaults, invalidation of draft
or restricted samples and withdrawal of the studio's last qualifying work.
TypeScript passed. React Doctor checked seven files with zero errors and
15 warnings in four files. The first Chromium pass found one pixel of
horizontal overflow on an unbroken software title in the native archive.
The archive now wraps these names in the heading and breadcrumb.

On ac0b121993cc Chromium verified three inert previews and 28 public
observations with zero horizontal overflow. All three archives passed
native, exact at 390 and 1440 px, nonmatch, discussion, general default,
exclusion, retained match and restoration checks. The game archive also
kept question pagination. Six scoped Admin axe checks passed at 390 px.
See var/studio-related-archives.json and var/studio-repeat-related-wrap.log.
Temporary subjects, accounts, designs and topics were removed. Signed-in
posting, translated paths, other browser engines and production caches remain open.

Before reverting the code, export any needed designs and remove the three
new surface types through Theme Builder. Older readers cannot use them.
No database migration or changes to Forum membership or posting permissions.

## Weekly template windows — 2027-01-01

Theme Builder template windows support an optional recurring weekly display
with all weekdays, full-day and overnight runs, up to four independent
intervals, a fixed UTC offset or a named IANA zone, and optional absolute
start and end dates. The server validates the stored MoboCom document,
rejects duplicate or invalid intervals, clips public runs to the absolute
envelope and keeps drafts out of public resolution. Named zones include the
previous local day for overnight runs and use the server time-zone catalog.

Focused domain checks passed for fixed-offset overnight runs, consecutive
full days, multiple intervals, DST transitions, template fallback and
temporary campaigns. Connected PostgreSQL passed the invalid, unauthorized,
stale, deadline, fallback and bounded-campaign scenarios. Chromium on the
existing `mobocom-app:3000` editor verified the weekly controls at 1440 and
390 px with zero overflow and zero scoped axe violations, then verified
future, active, expired, excluded weekday, cleared and restored public states.
The preview matched the exact UTC boundary and the guest deadline.
Duplicate intervals disabled saving. TypeScript and eight targeted cases
passed. React Doctor checked four files, zero errors and eleven warnings in
the existing Theme Builder page. Final UI candidate dbbf24e092d7. Receipt is
`var/studio-weekly-template-browser.json` and the fixture was removed.

Before downgrading, remove weekly schedules from the template index via
the editor. Earlier versions reject the weekly field. Keep absolute dates
for active campaigns. No migration or new permission.

## Shared styles for a selection — 2027-01-01

The existing bulk editor can link, switch and detach styles, or reset a
subset of visual groups. Link and detach counts use the same eligibility
check as the action. Restore combines the block IDs for the chosen groups.
Missing links and unrelated fields stay intact. Archived sources remain
readable for current users of the style. A no-op retains document identity.

On 9df0c7ca2c47 seven focused tests and TypeScript passed. React Doctor
analysed six files with zero errors and three warnings in existing grouping
and single-block controls. Independent review found no blocker. Authenticated
Chromium used an editor with a read-only kit and a temporary draft on
mobocom-app:3000. Of five selected blocks three inherited the chosen groups,
two changed links and four detached. The unavailable link and a sixth,
unselected block stayed intact. The editor retained each radius and the
cleared padding. Keyboard focus, undo, redo, PostgreSQL save and reload
passed. Both panels had zero scoped axe violations and no overflow at 390
and 1440 CSS px. Fixtures removed and the kit remained unchanged.

See var/studio-inherit-links-browser.json and var/studio-inherit-links-final.log.
The first saved padding assertion confused the preset's radius and padding.
The final run compares the four sides to the preset and preserves the
caret during screenshots to avoid a test-induced hydration warning.
No physical touch hardware or additional browser engine was tested.
Undo or restore the prior page revision to reverse the document edit.

## Restore one linked style group — 2027-01-01

On 35ffb2613bff, the inspector lists local values and cleared groups on
linked layers. Inherit removes only the selected raw group and suppression
marker. The existing link, other groups, device values and local ranges
survive. Undo reverses the edit. No new stored format or permission.

On f18741b59068, a successful draft write sometimes left the frame showing
an older version and CSS until a manual frame reload. See studio-field-frame-live.log.
The editor now checks the snapshot after three seconds of inactivity. It
requests one fresh frame only for a mismatched version with the same page,
sample, audience, time and base revision. Navigation, other edits, conflicts,
saved-only and comparison frames cancel or bypass this check.

Three linked style tests, a portable range test and two preview guards passed.
TypeScript passed. React Doctor checked three files with zero errors and
14 warnings. Local Chromium at 1440 restored a suppressed border
with Enter, tested undo and redo, and restored a custom dashed border.
The frame rendered 1px solid borders while keeping 27px and 21px corners.
Saving to PostgreSQL and reloading preserved both results and the unrelated
padding suppression in the document. The read-only kit was unchanged.
Scoped axe reported no violations. The fixture was removed. See
var/studio-field-browser.json and var/studio-field-final.log. Dev reload
interrupted the initial check. The final browser held hot updates during
editing only. Mobile hardware and other browser engines remain untested.

## Software version layouts — 2027-01-01

On d268487791f1, the 75th destination uses software.manage and existing
template guards. The version ID distinguishes releases with the same parent.
The sample list accepts title, slug, version and ID. The public software
and release publication checks apply to both sample lookup and preview.
The release directory and software title have independent defaults.

The connected suite covered scope, fallback, withdrawal, hidden and future
records and link isolation. Three targeted assertions, architecture and
TypeScript passed. React Doctor checked all six React files with zero errors
and 15 warnings including complexity in ReleaseView. Independent QA reviewed
the owner guards and the preview projection. Local authenticated Chromium
checked both admin panels with axe at 390, the version picker and the second
version preview. Seven guest checks included native, exact at 390 and 1440,
nonmatch, exclusion, remaining match and withdrawal. No horizontal overflow.
The public file kept a local control and the member file kept its guest lock.
No raw asset URL appeared and both click counts stayed zero. Fixtures removed.
Receipts in var/studio-version-browser.json and var/studio-version-*.log.
No purchase, download, additional browser engine or production test.
Withdraw the rule or clear the default to return to the owner layout.

## Public Forum topic layouts — 2027-01-01

The 74th destination uses the existing Forum permission, selection rules,
sample picker and the real thread owner for /forum/t/[id]. The public
page retains its native post stream, viewer and pagination. An unlisted
thread or a thread with an unavailable opening post, status or category
does not receive a layout. A preview uses the guest projection and disables
interactions. Topic reads with trackRead=false, including metadata and PDF
lookups, no longer initialize profiles or persist a due timer. They return
the stored view count. Hidden reply targets and solutions are omitted
from the data for viewers who cannot access those posts.

Local source 50422aa34119 passed 25 homepage/Forum tests, architecture,
TypeScript and isolated PostgreSQL. The connected test exercised section
permissions, shared and exact priority, withdrawal, unavailable samples,
hidden solution and reply references, lock expiry and preview state.
Chromium on mobocom-app:3000 checked both Admin selectors and scoped axe
at 390 px, a real preview without incrementing views, marking read, adding
history or closing a timed topic, then a live visit with the expected
increment and persisted closure. Eight guest checks covered publication
at 390 and 1440, page two with post 26, nonmatch, exclusion, another match
and withdrawal. No overflow. Temporary topics and account were removed.
See var/studio-forum-topics.json and var/studio-forum-topic{-units,-pg,-type,-architecture,-doctor,s-run}.log.
Doctor completed seven React files with zero errors and 38 warnings,
including component complexity, formatting, dialogs and form controls.

Signed-in reply and moderation flows, a downloaded PDF, translated pages
and physical devices were not browser tested. Clear assignments before
reverting the change. Preserve the template index because previous editors
do not recognize the scope.

## Forum badge and public group pages — 2027-01-01

After #777, the [inventory](../../specs/visual-site-studio/DESTINATION_EVIDENCE.md)
maps 73 registry IDs to routes, module owners and receipt names. Prior
observations span multiple candidates. The two new scopes reuse the
existing ForumShell, default assignment, record picker and rule system.
The public badge and group directories remain separate. Group eligibility
uses the Forum public SEO predicate, including automatic-group limits and
club exclusion. Restricted group views keep their original viewer checks.

The seven identity/homepage tests and architecture boundaries passed.
Isolated PostgreSQL verified both section permission denials, default and
exact selection, switching back, case-insensitive sample search, resolved
preview paths and loss of visibility after disabling a badge or restricting
a group. A dev memory restart interrupted a draft PUT in the first browser
run. The group checks and cleanup finished. The final run on source
075126a4531d verified the Admin directory links, condition pickers,
selected samples and 15 guest observations with temporary exact assignments.
Both routes preserved the native heading in the Forum shell, excluded and
nonmatching records kept the original layout, and withdrawal restored
the matching record. Group pagination retained the template. No overflow
at 390 or 1440 pixels. Scoped Admin axe passed at 1440 for the badge and
390 for the group. Both fixtures removed. TypeScript passed. React Doctor
reviewed eight files with no skips, zero errors and 15 warnings in four
files including complexity, fetch effects, response handling and dialog
semantics. Receipts in var/studio-forum-verified.json and
var/studio-forum-{verified-run,units,architecture,pg,type-final,doctor-final}.log.

Combined general and exact rules were checked only in isolated PostgreSQL.
Other engines, physical devices, translated routes and restricted signed-in
group rendering remain outside the browser evidence. Roll back by clearing
these assignments before reverting the code. Preserve the template index
and designs because older editors do not recognize the new surface IDs.

## Per-entry template overrides — 2027-01-01

On PR #777, direct fields cover 17 widget types and destinations cover eight.
The editor uses the existing eight copy and eight link slots per row, with
no schema change. A countdown can inherit or override its date, title,
completion text and button copy and URL. The template owns completion mode.
Dormant overrides can be cleared. Local widgets never receive obsolete
template fields. Keep the source library and existing site defaults intact.

On mobocom-app:3000 source 5222b07a4d40, 141 builder tests, architecture,
TypeScript and isolated visual-studio PostgreSQL passed. Tests cover the
calendar, locale slots, stale IDs, button availability, publication links
and detach of a compatible library design. React Doctor analyzed both
changed components without skips or errors and reported one complexity
warning in TabCopyFields. Authenticated Chromium verified deadline precision,
message and button changes, link validation, restore, persisted undo,
library and sibling isolation. Scoped axe had no violations at 1440 or
390 px. Guest Chromium under a controlled clock in Los Angeles verified
two deadlines on one shared template for each of tabs, accordion and
slides, separate links, one native body, a nonmatching page, withdrawal
and cleanup at the end. Receipts in var/studio-clock-copy-*.log and
var/studio-clock-copy-{editor,guest}.json. This is not a hardware test
or a browser pass for every widget or destination.

Rollback by restoring individual fields or withdrawing the scoped design.
Preserve documents before code rollback because an older editor can
discard unsupported override keys when saving.

## Countdown completion and nested lists — 2027-01-01

PR #776 introduced three local widget types at 75646d6d and a library test
at e1fbb32e. Its short preview smoke saw counters, progress and a timer.
The earlier type, architecture, database and Doctor logs referenced in the
first handoff included prior timing receipts. A longer run exposed an
accessible deadline that differed between the server and browser zones.
A dev chunk reload interrupted one attempt. The old expiry probe counted
both timer wrappers as active, and the old style assertion assumed the
widget ID was always the CSS selector. The corrected check verifies the
shared selector used for both the class and style tag, including local IDs.
The interrupted run's remaining draft and account were removed after
checking the exact draft ID, generated name and revision owner.

Source 4c19b197a766 on mobocom-app:3000 retains the 40-character deadline
and the previous document shape for legacy timers. The new controls select
visitor-local or fixed UTC time. A timer can show its message, add an
optional validated button or disappear on the public page. Hidden designs
remain editable. The clock has no authority over publication or permissions.
Rows use existing document limits. Persian decimal counters and progress
values work in narrow columns. No migration. Earlier editors may discard
the new properties on save. Preserve drafts and published documents before
rolling back to #776.

139 builder and interactive tests, architecture, container TypeScript and
isolated PostgreSQL passed. The fixture reads back two lists, a fractional
deadline, its completion mode and link. Four affected React components
were analyzed with zero errors or skipped checks. The 13 warnings involve
complexity, index keys, a label, fetching in an effect, a counter state
update and locale formatting. The deadline label uses stored text through
hydration, then uses the viewer's locale.

Guest Chromium with a Los Angeles browser zone and a controlled clock
checked two independent deadlines in each of tabs, slides and accordions
at 1440 and 390 px. Before expiry no completion link appeared. The first
deadline revealed three /blog buttons. The next showed two messages and
removed the accordion cell. Persian 42.5 and 75 percent rendered, including
under reduced motion. No hydration warning or measured overflow. The CMS
page retained native content, the other page stayed unchanged and
withdrawal restored the default. See var/studio-clock-guest.json. The
temporary public assignment only applied to a synthetic CMS page.

Authenticated Chromium on 4c19b197a766 verified an old visitor-local
deadline without expiry fields, adding a timer, changing
fixed offsets with milliseconds, setting a button, switching to hide and
back, reordering list items, limits of 8 and 12, deletion and sibling
isolation in the private draft. At 390 and 1440 px the date field passed
scoped axe checks and the inspector had no horizontal overflow. A concurrent
run hit a 30-second draft read timeout. The separate run allowed 120 seconds
for that request, passed and removed its fixture. See var/studio-clock-editor.json.
Physical
devices, other browser engines and cross-installation transfer remain
unverified.

## Local block motion timing — 2027-01-01

Candidate bd797d1c5051 adds a native timing map for local blocks
and ordinary layers. Page-load duration and delay, loop period, hover
transition and easing can inherit globally or override desktop, tablet and
mobile separately. Explicit zero survives validation. Device reset removes
only that device's overrides. Effect filters keep timing records for later
re-enabling. Local panel timing omits section and linked timelines.

Forty-two focused cases, architecture, container TypeScript and isolated
PostgreSQL passed. React Doctor analyzed four files without skipped checks and
reported three existing complexity warnings. Authenticated Chromium on
mobocom-app:3000 exercised saved CSS values, device inheritance, zero delay,
reset, copy/paste and undo for tabs, slides and accordion at 1440 and 390,
with scoped axe and no overflow. Guest Chromium checked 27 styled panels at
1440, 900 and 390, including motion durations, delays, easing, finite loops,
device-specific effects, reduced motion, native content, nonmatching rules
and withdrawal. Temporary fixtures were removed.

The first browser attempt hit a selector strict-mode error and a dev-server
memory restart. The selector was corrected and the clean rerun passed. No
physical-device coverage. No migration. Older readers ignore the new timing
fields on save, so preserve documents before reverting this change.

## Local block appearance and motion — 2027-01-01

Tabs, slides and accordion entries reuse the native Advanced controls on
local blocks. The shared validation path admits device typography and
spacing, colors, gradients, borders, effects and motion. The editor mounts
these controls on first opening. The style clipboard refuses unsupported
settings. Local CSS selectors depend on the normalized style, so independent
copies with the same widget ID cannot override each other.

Candidate abd1e03a73d7 passed 24 focused cases, architecture, container
TypeScript and isolated PostgreSQL. The connected scenario reloaded sanitized
styles after duplication, template save and detach. React Doctor analyzed
four files without errors or skips. Ten warnings cover complexity, labels,
keys and effects. Authenticated Chromium verified typography, borders, shadow,
reset, persisted undo and sibling isolation for all three presentations at
1440 and 390 with scoped axe and no overflow.

Candidate 3fcdef2ce78e only changed the editor device and clipboard grid
after that run. Rechecked the tab editor at both widths, including the single
device row, copy, paste and undo. Guest Chromium at 1440, 900 and 390 checked
27 styled panels with repeated IDs, computed text size and color, border,
shadow, keyboard selection, motion at 900 and reduced motion at 1440 and 390.
The nonmatching page and native owner content survived. The scoped template
was withdrawn and temporary fixtures removed. No physical device coverage.
No migration. Older readers can discard the local advanced fields on save,
so preserve the document before reverting the editor and renderer.

## Panel library round trip — 2027-01-01

Candidate b2a659f0d9d1 lets authors save an entire standalone panel through
the existing page-template API. Template selectors refresh without editing
the source. Compare-and-set writes retain unrelated library records. An
independent copy of a compatible linked design includes displayed overrides.
The entry retains its title, fallback and slide settings. Unsupported layouts
and protected content stay linked. Saving a shared copy does not assign it
or publish the source. Existing 20-template and eight-local-block limits apply.

Twenty-three focused cases, architecture and container TypeScript passed.
Isolated PostgreSQL covered simultaneous saves, sanitized content, removal,
draft preservation and conversion. React Doctor analyzed five files with no
errors or skips. Ten warnings concern inspector and template panel complexity,
effects, labels and keys.

Authenticated Chromium on mobocom-app:3000 saved a two-row design and checked
the refreshed selector, local conversion, persisted undo and reuse in a
second unassigned draft for tabs, slides and accordion. The preview retained
61.2 and 38.8 column widths. The controls passed scoped axe checks, with no
overflow on the save panel at 390 and 1440. No browser page errors. A dev
server memory restart interrupted the first integrated run. The retry passed
and temporary fixtures were removed. No physical device or guest publication
was used for these controls.

No migration. Revert the patch together to remove the controls. Earlier
editors can round fractional widths on save. Preserve the design before
editing with an earlier version.

## Duplicate local rows and move across shared sections — 2027-01-01

Candidate fddb66328a7d duplicates the selected standalone row immediately
after its source. The copy has fresh block IDs, actual displayed order and
placement, local column layouts and its own styling. The editor selects
the new row and first copied block. A failed capacity check leaves the
original intact. Shared-template entries can move eligible blocks across
compatible sections. Explicit source and destination section IDs preserve
legacy local behavior. Stable built-in section IDs survive worker changes.
Protected sections and mismatched visibility are excluded. Older renderers
ignore cross-section moves. No migration. Reverting the patch leaves copies
as ordinary rows. Retain a document copy before saving with older readers.

Twenty-two focused cases, architecture and container TypeScript passed.
Isolated PostgreSQL reloaded separate sanitized blocks and the cross-section
assignment with an unchanged sibling and library. React Doctor analyzed five
components without errors or skips and reported seven inspector warnings
about complexity, a label, list keys and fetching in an effect.

Authenticated Chromium on mobocom-app:3000 duplicated a styled row with
a column layout, edited the new heading independently, transferred a shared
heading, restored it and undid the restore in tabs, slides and accordion.
All six 390/1440 views showed no scoped axe issues, page errors or overflow.
The editor fixture filtered development refreshes. Guest Chromium checked
18 panel states on an exact local CMS rule with Enter navigation, original
and copied headings, moved and untouched shared siblings, control and
withdrawal. Temporary records were removed. See var/studio-panel-duplicate{,-slides,-accordion}.json
and var/studio-duplicate-guest.json. Other engines, physical touch and
full authoring coverage of every block type remain open.

## Multi-row layouts inside standalone panels — 2027-01-01

Candidate be8f59cfa0d7 builds up to eight rows per standalone tab, slide
or accordion entry. Select the row for insertion, choose columns, widths,
gap, padding, tone, color, vertical alignment and phone order. Move rows
or move a block to any standalone column. Removing a row transfers its
content to the preceding row, or the following one for the first row.
The eight-block cap per entry is unchanged. No migration. Single legacy
layouts retain their existing representation. Multi-row designs need the
new reader. Save a copy before editing in an older version, which can
display the fallback and discard the new fields on save.

Twenty targeted tests passed, including repeated geometry isolation,
rejection of duplicate IDs, expansion accounting and maximum row styling.
A separate boundary check moved a 12,000-character record to the final
column of row eight and back through all seven removals. Architecture,
container TypeScript and isolated PostgreSQL passed. Draft reload retained
ordered geometry, row appearance and sanitized text. React Doctor examined
four files without errors or skips. Seven inspector warnings cover complexity,
a label, index keys and fetching in an effect.

The first editor attempt was interrupted by an automatic Next development
server memory restart. Another dev refresh reset the inspector selection.
The final authenticated Chromium run on mobocom-app:3000 filtered dev
reloads and could reselect the saved widget. All three presentations
passed creation, sibling isolation, moving a heading to another row,
background, alignment, padding, row reordering, shrinking to one column,
removing a row with content and persisted undo. Two viewport sizes per
presentation (390 and 1440) showed no scoped axe violations, page errors
or horizontal overflow. See var/studio-panel-rows{,-slides,-accordion}.json.

Guest Chromium verified the published layout on one temporary local
CMS page. Enter activated the second entry in tabs, accordion and slides
on desktop and phone widths. Twelve panel observations checked the two
row sequences, background color, alignment, padding, 65/35 ratio, reverse
mobile order and overflow. The control page remained native, owner content
appeared once and withdrawal restored the baseline. Temporary records were
removed. See var/studio-rows-guest.json. Physical touch, additional browser
engines and transfers across sections of shared templates remain open.

## Blank tab, slide and accordion layouts — 2027-01-01

Candidate 54b0c83cdec0 adds an optional local row of one to four
columns, proportional widths, gap and mobile order. Standalone panels
share the 14-type local block editor and its eight-block limit. Reducing
the column count retains every block and resets widths. No migration or
new template record. Empty entries and older renderers use fallback text.
Switching designs clears local edits. Standalone layouts can travel
in design files. A shared template reference remains site-local.

Sixteen targeted cases, architecture, TypeScript and isolated PostgreSQL
passed. The database case verified sanitized text and retained the second
column, width split, gap and mobile order. React Doctor analyzed all four
components with zero errors and seven warnings in inspector and renderer
for labels, keys, fetching in an effect and complexity. The first browser
attempt lost the editor to a development server memory restart. With dev
refreshes filtered, authenticated Chromium on mobocom-app:3000 verified
all three presentations at 1440 and 390 pixels. The heading in column two
kept its level, alignment and tone. The 65/35 split, gap and reverse
setting survived draft persistence. Collapsing to one column retained the
heading. Undo restored it to the second column. Removal exposed fallback
text. Undo restored the block without affecting the shared sibling.
Scoped axe, browser errors and horizontal overflow checks were clear.

Guest Chromium verified all 14 block types across two tabs on a disposable
CMS page. At 1440 the columns sat side by side and at 390 they stacked
in reverse order. The exact rule preserved native content once, left a
second page unaffected and restored the baseline on withdrawal. The
fixture waited for the page to load before switching tabs and checked
the spacer using its dedicated markup. Temporary data was removed.
See var/studio-panel-blank{,-slides,-accordion}.json and
var/studio-blank-types.json. Full editing coverage for every type,
published slide and accordion interaction and physical touch remain open.

Candidate 667afad8cfb3 extends only image transfer and checks after
the browser run. Nineteen targeted tests, architecture, container types
and isolated PostgreSQL passed. A single asset used by a slideshow,
editorial text, a local image and local rich text traveled once in a
bundle. After removal of the original, a separate storage root and a
new catalog identifier restored all occurrences. A link to the same URL
was preserved. This used one database, with isolated files and catalog
identities. Two separate installations and browser mapping of nested
images remain unverified. Roll back by reverting this change before using
new layouts or retaining a copy of the document before editing with
an older validator.

## Insert and edit local blocks in reusable panels — 2027-01-01

Candidate fd0ac35a6732 lets a tab, slide or accordion entry with a template
add eight independent blocks. A 14-type allowlist shares content fields,
the basic style inspector and validation with the main canvas. Rich text
uses the existing server sanitizer. Local blocks participate in movement,
ordering, guest descriptions and publication checks. Removing a local block
clears its rank and placement. Selecting a different template clears local
blocks. No migration. Older renderers show the original template.

Fifteen focused cases passed including round trips for all 14 types, long
text, stale targets, capacity, invalid URLs, repeated IDs and rejected
code or template injection. A boundary check accepted an expanded cost
of 1000 and rejected 1010. Architecture, TypeScript and isolated PostgreSQL
passed, including sanitized rich text after draft reload and unchanged
sibling and library. React Doctor examined three components without errors
or skips and reported six inspector warnings for labels, keys, effect
fetching and complexity. Authenticated Chromium on mobocom-app:3000 tested
all three presentations with a styled heading, second-column insertion,
ordering before the image, preserved links, unchanged sibling, removal
and persisted undo. Scoped axe and overflow were clean at 390 and 1440.
The fixture filtered development reloads and removed temporary records.
Browser coverage of the other 13 types, blank layouts, published visitor
checks and physical touch remain open.

## Moving blocks between panel columns — 2027-01-01

Candidate 71b970dd8b83 extends the group picker to other columns in the
same section, including their nested groups. Each assignment addresses
the original block. Resolve visibility first, then plan transfers, compact
groups and apply local ordering. Reject incompatible responsive visibility
or owner columns. Each column holds up to 12 widgets. Excess transfers
fall back to their source. Older renderers ignore cross-column choices.
No migration. Local insertion and moving between sections remain open.

Fifteen focused tests included guest visibility, full-column cycles,
capacity fallback, span preservation and nested groups. TypeScript,
architecture and isolated PostgreSQL passed. React Doctor covered the
changed component without skips, errors or warnings. Chromium on
mobocom-app:3000 tested tabs, slides and accordion entries. A button
moved to the image column, kept its custom link, moved before the image
and returned to its original column on reset. Undo persisted and the
sibling retained its own link and original column. Scoped axe and overflow
were clean at 390 and 1440. The authenticated fixture filtered development
refreshes and cleaned up the drafts and account. Published visitors and
physical devices were outside this run.

## Local group assignments in reusable panels — 2027-01-01

Candidate b38f5461938a allows each tab, slide or accordion entry to move
up to 32 unpinned blocks among groups or out to their column root. The
inspector reorders the resulting siblings. Moving or restoring clears
the selected block's previous rank. Changing templates clears assignments.
Older renderers use inherited groups. No migration. Cross-column movement
and inserting new blocks directly in an entry remain open.

Thirteen focused cases covered two-way swaps, removed groups, guest
visibility, pinned positions, nested order, ordinary container editing and
transfer. Isolated PostgreSQL verified draft persistence and unchanged
template and sibling before the UI-only destination field extraction.
TypeScript and architecture passed. React Doctor checked all three edited
components without errors or skips. Seven existing inspector warnings
remain. Authenticated Chromium on mobocom-app:3000 verified all three
presentations, nested assignment, reorder, preserved link, sibling,
reset, root assignment and persisted undo. Scoped axe and horizontal
overflow were clean at 390 and 1440. The fixture filtered dev refreshes
and cleaned its account and drafts. Visitor publication and physical
touch were outside this run.

## Independent layouts for reusable panels — 2027-01-01

Candidate c1a66eb52e61 adds a shared column inspector to the tab, slide
and accordion item fields. Each entry can override up to eight column
or group layouts including device widths and grid breakpoints. The first
edit copies that target's layout. Reset returns to the latest template.
Template changes clear local choices. Widget membership stays intact.

Twelve focused tests, TypeScript inside mobocom-app, architecture and
isolated PostgreSQL passed. React Doctor checked four files with no errors
or skips and seven warnings in inspector.tsx. Chromium on localhost:3000
verified a 65/35 split, container breakpoints, separate sibling, reset
and persisted undo in all three presentations. Accordion also wrapped a
second column and reset it independently. No scoped axe violations or
horizontal overflow at 390 or 1440. The browser fixture suppressed dev
reloads after initialization and removed its temporary data. Older
renderers ignore local layout fields. No migration. Physical touch,
published visitor proof and movement between groups remain open.

## Per-entry destinations and block order — 2027-01-01

The tab inspector reuses the canvas link field and page anchor choices.
Each entry accepts eight local links and the order of up to 64 direct
widgets. The shared projection keeps dynamic destinations, pinned slots
and group boundaries intact. Clearing links and resetting order are
independent. Switching templates clears both. The public renderer,
description and publication checklist share the projection.

Candidate 0771bac63b50 passed seven focused cases, container typecheck,
architecture and isolated PostgreSQL. React Doctor examined five files
with eight warnings in the inspector and renderer, no errors or skips.
Authenticated Chromium on mobocom-app:3000 verified all three presentations.
Each exercised three destinations, invalid input, reordered preview,
unmodified sibling, reset and persisted undo. Accordion also switched
templates and recovered the previous settings. The new panels had no
scoped axe issues or horizontal overflow at 390 and 1440. Tests filtered
development reload messages and removed temporary drafts and accounts.
No migration. Earlier renderers use the shared order and destinations.
Cross-parent movement, published visitor behavior and physical touch
remain open. Review internal anchors after renaming sections.

## Per-entry template images and alternative text — 2027-01-01

The existing tab item inspector now supports direct static image and hero
widgets in each tab, accordion panel or slide. Select a library image with
the same page permission and Media revision check used on the canvas, or
apply a validated local or HTTPS address. Each item keeps up to eight
changes and the existing total list size limit. Alternative text can
change independently. Clearing the selection restores inheritance.
Switching templates clears both image and copy overrides for that row.
Dynamic source or alt bindings take priority. The publication checklist
uses the resolved images. File transfers reject dormant template IDs.

Candidate 4a139925fd04 passed five focused cases, architecture, container
TypeScript and isolated PostgreSQL including personal draft storage,
unchanged library and sibling, stale media revision and access refusal.
React Doctor analyzed five files with no errors or skips and ten warnings
in CanvasImage, inspector and BuilderRenderer. Authenticated Chromium
on mobocom-app:3000 verified invalid URL refusal, preview, sibling isolation,
restore and persisted undo in all three presentations at desktop width.
At 390 and 1440 the image inspector had no scoped axe issues or overflow.
Tabs additionally verified a real library selection and separate server
preview. Accordion verified switching templates and undo. Transient Next
development reloads interrupted early attempts. Successful runs filtered
dev reload messages only. Fixtures were removed. No migration. Older
renderers show the shared defaults. Published visitor checks, image edits
inside deeper child templates and free nested layout editing remain open.

## Restore the reviewed design — 2026-12-31

PreviewComparison offers a version-specific confirmation once both
frames are ready. Changing versions discards that confirmation. Dirty,
conflicted or uploading editors cannot restore. The existing history
route passes the saved digest to builderHistoryOwner. The same transaction
checks it, rechecks permissions, records history and audits the restore.
A successful restore reopens the saved document through the normal load
path, including personal draft recovery. Legacy unowned drafts still clear.
Linked styles and dynamic data retain their current values.

TypeScript, architecture and the isolated builder-history PostgreSQL
scenario passed, including stale rejection with unchanged audit and history,
personal draft retention, script permissions and rollback on audit failure.
React Doctor completed all three components with zero errors and 18 warnings
on complexity, effects, locale formatting and preview frames.
Authenticated Chromium on mobocom-app:3000 compared titles, cancelled,
changed versions, confirmed the reviewed digest and verified the restored
heading in storage and on the canvas. Both 390 and 1440 px passed scoped
axe and overflow checks. See var/studio-history-restore-smoke.json.
Development reloads and a collapsed layer panel interrupted earlier checks.
The final run filtered development reload messages and checked the rendered
canvas. Fixtures removed. Restore the preceding version to undo. Revert
the UI before reverting the optional digest guard. No migration.

## Weekly display conditions

Repeat weekly in Display conditions applies to a section, column or block.
Select one or more starting weekdays, one interval in minutes and a fixed
UTC offset in quarter hours from −12 to +14 hours, or a supported named IANA zone with spring-forward and fall-back rules. An earlier end crosses
midnight. Equal times cover 24 hours. Start is inclusive and end exclusive.
Absolute dates clip the runs. Preview time lists the current or next run
relative to the chosen instant. Site visibility, linked and loop-card guest
cache deadlines and the preview share displayWindow. Essential slots stay
visible. This does not schedule template publication, change permissions or
update an already opened page. No migration. Before downgrading, remove or
detach any published design that relies on weekly hiding. An older reader
ignores this condition.

On a995d338 TypeScript, architecture and 63 interactive tests passed.
Cases include invalid fields, fixed offsets in both directions, the year
boundary, consecutive full days, a clipped run, linked cache expiry and
owner-slot retention. React Doctor completed three files with two warnings
for the preview submit handler and a bounded weekday lookup. An authenticated
Chromium draft on mobocom-app:3000 checked Thursday 22:00 to Friday 02:00 at
UTC+03:30. Four headings appeared at the start, disappeared at the end and
returned next Thursday. Preview jumps left the draft version unchanged.
Scoped axe and overflow checks passed at 390 and 1440. See var/studio-weekly.json.
Physical devices and deployed cache rollover remain open. A weekly rule may now contain up to four independent intervals. The legacy from/until shape is preserved for one interval. Stored intervals are sorted by start time, including overnight runs. The unit suite covers morning and overnight intervals together. A focused Chromium run on mobocom-app:3000 saved two intervals and America/New_York through the panel, passed axe and overflow at 390 and 1440, and removed its draft fixture. See var/studio-weekly-multi.json and var/studio-weekly-zone.json.

## Direct gradient controls and heading paint

GradientCanvas edits angle and centre on the existing gradient swatch for
ordinary fills and background layers. A pointer preview stays local until
release. Escape cancels. The existing sliders remain usable. Keyboard and
touch share the same physical direction even in RTL. Under gradient and
shimmer only, AdvancedStyle accepts an independent validated headingFill.
It uses the existing gradient reader, bounded angle and kit/hex colours.
Keep the text colour available to the outline and clear only the glyph
interior. Screen paint is conditional on CSS support and normal colours.

On 2f2ffee1 Chromium on mobocom-app:3000 verified direction, Escape, one
undo, radial and conic adjustments, keyboard and emulated touch input,
live preview and a private draft. See var/studio-gradient-direct.json.
Before the fix, Chromium, WebKit and Firefox all computed a transparent
stroke. Afterward all three retained the specified stroke and printable
text on a local CSS fixture. See var/studio-outline-{before,after}.log.
On 05f0525f a second authenticated Chromium draft verified heading paint
independent of the section, custom stops, shimmer, reduced motion and preset
recovery. See var/studio-heading-fill.json. Both scoped axe and overflow
checks passed at 390 and 1440. Both drafts and users were removed.
TypeScript, architecture and 75 builder and motion tests passed. React
Doctor reviewed three files with three warnings for complexity and index
keys. No physical touch test. Rollback keeps ordinary fills and falls
back to preset heading effects. Older readers discard headingFill on save,
so keep a revision before editing with an older build.

## Portable query overrides — 2026-12-31

Version 3 design files preserve safe per-use query settings while requiring an
explicit same-type destination query. Ordering, featured mode, offset, count,
product kind, filter and paging controls, category matching and supported
relationships can follow each block. Category, author, tag and manual entry
selectors remain destination-owned because their values are site-local.
Export rejects unknown or invalid override fields. Import validates each value,
restores the override list after linking and keeps the shared query editable.
Legacy files without overrides remain unchanged.

The builder-transfer suite now covers a safe override round trip, stale target
revision handling and rejection of site-specific selectors. TypeScript and
architecture checks remain part of the integrated receipt. Custom card transfer,
permission-scoped overrides and two-installation browser evidence remain open.

## Local template text in tabs, accordions and slides — 2026-12-31

The existing tab item editor offers a field and locale picker with up to
eight explicit plain text values per row. They follow the item on reorder.
Clearing a value restores inheritance. Switching templates clears the row's
overrides. Static heading, hero, CTA and button copy are eligible. Dynamically
bound fields, URLs, HTML, code and deeper template widgets remain outside
the picker. Rendering and description extraction project the same values
after resolving the template. Keep the existing depth and cost checks.

Five focused cases passed including independent template loads, both
locales, all three presentations, unavailable template fallback and
rejection of link and dynamic field overrides. Architecture, container
typecheck and connected PostgreSQL passed. The database test verified
that a personal draft keeps the override without changing its sibling or
library record. React Doctor analyzed three files, no skips or errors and
eight warnings in the inspector and renderer. No migration. A rollback
to the earlier renderer shows the shared template defaults.

Authenticated Chromium on mobocom-app:3000 exercised all three presentations
with two instances of the same template. The first heading changed in the
preview, its sibling retained the original, and restore and undo persisted.
Scoped axe and panel overflow passed at 1440 and 390 for each. The harness
kept its dev socket open across Next restarts. The tab screenshot logged a
React hydration warning for caret-color on unrelated newsletter controls.
Keeping the caret unchanged in the accordion and slide captures avoided
that warning. Three additional checks covered nested display deadlines,
loop templates and menu reference safety. Two-site browser evidence,
free nested layout edits and physical touch checks remain open.

## Portable custom loop cards — 2026-12-31

Version 3 design files can carry Journal, Store and media loop-card slots
without exporting a source template document or trusting a source ID. Each
slot records its compatible type, use count and source name. The review panel
requires an explicit destination card choice. Only current compatible bundled
or user templates are listed. A changed, removed or incompatible destination stops
insertion. Card IDs are restored only after the destination revision check.

All 11 focused transfer cases, architecture, container typecheck and isolated
PostgreSQL passed, including Origin, owner scope, module off, incomplete
choices and changed card refusal. An earlier synthetic catalog covered a
changed query. On candidate 9bde88e39a56 authenticated Chromium used the
real catalog on mobocom-app:3000, exported and reviewed a media list,
confirmed 409 for a stale card, saved both replacement cards and verified
the restored private draft after undo. Scoped axe and overflow were clean at
390 and 1440. React Doctor reported six warnings and no errors or skips.
No migration. Card documents, two-installation verification and rollback
across libraries remain open.

## Portable image bundles — 2026-12-31

The existing design export can wrap its version 1–3 document with
deduplicated public library images. Source reads require the uploader or
a library manager. An eligible original may omit the site's serving
watermark. Only canonical active local files enter the bounded reader.
Strict WebP conversion strips metadata. Public serving is unchanged.
An export allows 24 reads, 12 MiB each in aggregate input and output
and an 18 MiB JSON envelope. Unsupported addresses remain references.

The browser unwraps the envelope locally, submits only the original
design for inspection, matches by reviewed URL and displays thumbnails.
The editor must choose library replacements, opt into retaining addresses
or explicitly create public library files through the standard media route.
Confirmed uploads survive a failed batch in the open review. Check the
library before retrying an uncertain write. Insertion revalidates selected
IDs, revisions and component fields. Undo and closing retain public uploads.

On mobocom-app:3000 Chromium exported two local images and kept the
external reference. It rejected a mismatched file, checked read-only review
and a malformed upload, interrupted the second upload, retried only that
image, inserted into the draft and undid the insertion. Ordinary links
were preserved. At 390 and 1440 px scoped axe and overflow passed.
Next restarted under dev memory pressure during initial navigation.
The same run recovered and removed its test account, template and files.
See var/studio-transfer-media.json. TypeScript, architecture and ten
transfer tests passed. React Doctor covered four components with zero
errors and six warnings on component complexity, async work and URL lifetime.

The isolated visual-studio PostgreSQL check covered non-owner, archived,
missing and oversized files. It removed the source, decoded the bundle in
a separate storage root, registered a new asset, rejected the absent source
and verified the new slideshow and rich text references. See
var/studio-transfer-media-pg.log. Both roots shared one test database.
Two independent installations, audio and video transfer remain open.
Revert client and bundle wrapping together. Keep the original design
envelope and library assets. No migration or published change.

## Personal design alerts — 2026-12-31

Once an editor has contributed, Team notes offers replies and state
changes, replies only or off for this design. Existing discussions default
to all eligible updates. The versioned review setting retains at most one
choice per current contributor. A write checks the discussion and previous
choice, claims the stored value and audits the change without the choice
or note body. The discussion version stays unchanged. Other editors see
only their own setting. Removing the last contribution resets that choice.
Existing inbox entries and external channel preferences are untouched.

Isolated builder-reviews PostgreSQL verified participant scope, invalid
and stale choices, privacy, audit, removal, page isolation and delivery.
Two authenticated Chromium sessions on mobocom-app:3000 checked a muted
reply, a resumed status alert, saved choices after reload, unsent text,
deep links and keyboard focus. Scoped axe and overflow passed at 390 and
1440 px. The draft and synthetic staff were removed. See
var/studio-review-preferences.json. TypeScript and architecture passed.
React Doctor reported two warnings on complexity and loading reset and
zero errors. No migration. Reverting the writer restores all eligible
alerts and the older writer drops stored choices on subsequent edits.

## Team note alerts

The site review writer calls builder-review-notices after a successful
claim. Replies and state changes notify the starter, or the last different
reply author if the starter acts. A participant who fails current access
checks receives nothing. STUDIO_REVIEW is in the content category, with
external channels disabled. A link opens the authorized thread, selects
the appropriate tab and focuses the discussion. Older links can outlive
the note. A missing discussion gives an unavailable message.

The isolated builder-reviews check on 348028c3 covered concurrent replies,
no duplicates, permission loss, no self notice and no body leakage.
With the category added, c8ae6971 passed TypeScript and a local Chromium
run on mobocom-app:3000 with two synthetic staff sessions. The content
inbox API returned two notices for the starter, none for the peer and
one for the peer after mobile reopening. Navigation to the returned link
showed the resolved and active thread. Dialog axe and overflow checks
were clear at 390 and 1440. The draft and both accounts were removed.
See var/studio-review-alerts.json. React Doctor reported two warnings
in LayerReviews (complexity and loading reset) and no errors. Architecture
passed. To roll back, remove the new writer call, category entry and
deep-link handling. Retain existing inbox records and review protections.

## Temporary landing designs

Publish an unassigned page with both dates from the destination picker
using «نمایش موقت با حفظ پیش‌فرض». The ordinary selection button still
replaces the base. Nine full-page targets accept campaigns. Each uses
the same section checks, revision claim and strict audit. Conflicting
intervals fail at publication and edit. Adjacent intervals are valid.
The base can be changed independently. Cancellation returns the temporary
design to drafts. Cancel all campaigns before downgrading to a reader
that only understands one placement.

On 00febd9d, site-identity-homepages checked destination permissions,
overlap rejection, touching intervals, cancellation, an attempted move,
draft recovery and the unmodified base. Two focused tests verified
boundary precedence and order independence. In Chromium on mobocom-app:3000
the Admin published and cancelled a temporary Home design. Guests saw the
saved base before and after the window and after cancellation. They saw
only the temporary heading in the active interval at both widths. Removing
the base restored native Home. The two panel sizes passed scoped axe and
overflow checks. The test changed windows around the current time. It did
not wait for a multi-day transition. Fixture removed. See
var/studio-campaign-override.json. TypeScript and architecture passed.
React Doctor completed five files with zero errors and 14 warnings in
the existing picker, theme list and rule tester. Source parity differed
only in generated tsconfig.json.

## Template display windows

In Theme Builder open Placement or Display rules, enter a local start or end
and save. The form requires the current template version. Published entries
participate from the start until just before the end. A draft stays private.
Manual links to a timed template respect its window. An inactive placement
still reserves the destination. The next eligible rule or native view can
render outside it. To remove the restriction, clear the window. To remove
the override, withdraw the template. Clear schedules before reverting the
feature because older readers do not enforce the metadata.

Two focused node tests covered boundary ranking, malformed dates and
guest HTML expiry under slow or failed refresh. Isolated PostgreSQL on
df48732d checked actual writes, permission denial, missing and stale versions,
deadline calculation, the unchanged assignment and recovery. The first
browser pass exposed a contrast issue on the help text.

On b46d3598, the corrected panel had no scoped axe violations or horizontal
overflow at 390 and 1440 px. Authenticated Chromium saved Tehran local time,
verified UTC round-trip and invalid ordering, and tested the exact start
and end instants in the simulator. Guest Home changed as expected before,
during and after a campaign. The body advertised both upcoming deadlines.
Clearing the schedule and withdrawing the assignment worked. Fixture removed.
See var/studio-template-window.json. TypeScript and architecture passed.
React Doctor completed five files with zero errors and 14 warnings on the
existing homepage, template list and rule tester. No warning on the new
fields. The development server served these checks. Production cache
transitions, direct timed links on all owners and other engines remain open.

## VIP pricing and a designed landing

An active custom VIP landing intercepted a plan link from the local
catalog on a6342b04. The browser saw the custom marker and no pricing
section. On a7cfffd3 a valid plan request or `?plans=1` opens the native
catalog after the existing membership guard. An unknown positive plan ID
uses the catalog's own fallback. The ordinary URL, a malformed ID and
repeated plan keys retain the custom landing. Club and renewal links
now carry a server-readable query. An old URL containing only a fragment
does not send a selection request to the server.

See var/studio-public-vip-selection-{before,after}.json. The final 10
guest Chromium observations included 390 and 1440 px plan selection,
the guest sign-in return link, no overflow and withdrawal of the test
layout. The second width initially reused a fragment navigation with no
HTTP response. The revised helper reloads for the second observation.
The catalog exposed a working plan link. A different nondefault plan,
the Club pages, translated visits and live checkout remain unverified.

## Member panel recovery

The renderer chooses the account slot after display and style resolution.
Hidden and duplicate placements cannot displace a usable account form.
The dashboard checks which panels the signed-in member actually has.
If either mobile or desktop would be empty, both use the original overview.
Whole-overview and individual-panel placements stay mutually exclusive.
Withdrawing either layout in the picker restores the corresponding owner.

On a6342b04 Chromium completed 12 observations, including two separate
customer sessions at 390 and 1440 px. Each saw their own name and profile
field once. The correct panel appeared and the overview returned when
the requested panel was unavailable. Both templates were withdrawn.
A guest was redirected to login and received HTTP 401 from the overview.
Foreign user ID queries left each response private, no-store and specific
to the current session. No horizontal overflow. See var/studio-public-members.json.
The initial helper targeted the wrong login tab. It was corrected for the
two sessions and both runs cleaned up. The isolated site-identity-homepages
suite passed on 92b77ae6 before extracting the panel collector. Both focused
dashboard rendering tests passed after extraction.

## Primary landing assignments

On 62b58479, the guest browser on mobocom-app:3000 observed each landing
before assignment, with a unique heading at 1440 and 390 px, and after
withdrawal. The marker stayed off Journal and Store filters, media listing
pages, the older Forum pagination link and unrelated search pages for Home
and VIP. No horizontal overflow across 45 observations. The Next development
server restarted before the Home template creation returned. Cleanup ran
and a separate run rechecked assignment state and completed Home.
See var/studio-public-landings.json. Both fixtures were removed.

## Copy a saved layout to a different listing

In the destination picker open «کپی چیدمان از یک فهرست دیگر». Choose a
general design on another enabled listing. The summary counts saved sections
and widgets. Preview opens the saved version. The server creates a separate
draft with the new owner's content slot and a fresh general rule. Review
static text and links before making the draft the default. Reusable resources
remain linked. A later change to shared styles can still affect both layouts.

The homepage endpoint verifies settings, CMS and both sections' permissions.
Summary and copy share the saved source lookup. A copy uses the current
index and document revisions, repeats permission and availability checks
inside the transaction and writes a strict audit event. Personal autosaves,
page code, chrome, publication and conditional targeting stay behind.
The shared transfer validator resolves nested embeds and cards. Only this
whole-listing transfer may carry its own native slot.

On mobocom-app:3000 the guest browser checked 15 fixed media listings
(84 observations on 56d0bace) and 13 fixed Forum listings (67 observations
on 9b6d18d5). A distinct marker appeared with one native heading at 390
and 1440 px. An unrelated route and the restored view lacked the marker.
Searchable listings also received a query. No horizontal overflow.
The first media run lost a connection on Next development server restart.
The complete rerun verified the observed assignments before retrying.
Receipts are var/studio-public-{media,forum}-directories.json.

The nine scoped listings passed 63 guest observations on 62b58479. A pair
of synthetic records per listing distinguished an exact rule, a nonmatch,
an excluded record and a still-matching record. The original page returned
on withdrawal. No horizontal overflow was detected and fixture cleanup
completed. See var/studio-public-scopes.json.

On 62b58479 authenticated Chromium copied a saved movie listing to series.
Source and copy previews kept their own MOVIE and SERIES filters and
the same layout. Both guest pages stayed unchanged. No scoped axe findings
or overflow at 390 and 1440 px. Temporary actors and designs were removed.
See var/studio-browse-copy.json. Isolated site-identity-homepages verified
origin, both permissions, maintenance during commit, source and index
changes, private draft isolation, unsafe references, clipboard restrictions
and audit failure rollback. The maintenance fixture initially mocked the
wrong import path. The corrected check passed. TypeScript and architecture
passed. React Doctor completed two files with no errors and two warnings
in DefaultDesign for complexity and the existing fetch effect.

Rollback by withdrawing a published copy in the destination picker.
Generated drafts use existing documents and have no schema dependency.

## Keep directory and theme tools visible

Guest Chromium on mobocom-app:3000 at 390 and 1440 px checked the feed,
people, businesses, prompts, celebrities and studios. On 1e9146e2 all 48
baseline, assigned, filtered and restored observations passed. Each design
wrapped its native control or heading once. See var/studio-public-directories.json.

A separate regression showed that setting the only owner widget to hide
on mobile removed the people search form at 390 px. SectionFrame counted
slots without checking their final visibility. ThemeFrame also selected a
slot before shared styles could resolve. Both now use the existing listing
guard in BuilderRenderer for visual slots. It keeps the native tool outside
an unusable placement. Authored sections retain their own spacing. No
stored designs or permissions change.

On 56d0bace the people form stayed visible in all eight observations.
Another 17 public checks covered fully transparent slots for search and
404, native controls, status, filters and withdrawal. No horizontal overflow.
See var/studio-protected-tool-{before,after}.json and var/studio-protected-search.json.
All temporary layouts and actors were removed. Isolated PostgreSQL
site-identity-homepages, TypeScript and architecture passed. React Doctor
reported no errors, warnings or skipped checks in either frame. The archive
uses the same theme frame. The transparent placement scenario was exercised
on search and 404 only. To roll back, revert the frame changes and keep
native content in a single visible slot.

## Search states and 404 recovery

SearchView uses the native results, empty and suggestions branches for
template selection. The three state targets work only in search rules.
The general picker continues to require an unconditional default. The
rule probe simulates metadata. At render time a missing document also
falls through to the next eligible layout. The query and filtered count
are text projections. They cannot be selected as single-entry display
conditions. The live sample distinguishes a blank initial view from
resetting to the automatic term. Typed reserved strings round-trip.

On ddb5c60b, authenticated Chromium saved and reopened all three rules
on mobocom-app:3000. Guest checks covered the original missing route,
a temporary 404 design, recovery controls, a nonmatching search page,
withdrawal, three published search states and filtering one synthetic
article down to zero. Both widths preserved the 404 status and all three
states matched the rule tester. A 19 px mobile overflow on an unbroken
query was fixed by wrapping the bound text. Withdrawing the search
templates restored native rendering. No previous search or missing page
template was active. No production data or external services were used.

On 1e9146e2 the binding list was separated from entry visibility. Two
focused Node tests, site-identity-homepages on isolated PostgreSQL,
TypeScript and architecture passed. React Doctor analyzed all seven
React files with zero errors and 15 warnings, including complexity,
dialog semantics, response handling and index keys.

The 17 guest observations, three rule checks and private 404 preview
are recorded in var/studio-search-guest.json from the completed stages
of the local browser log. The next editor action timed out on a hidden
tab. The separate authenticated editor run used the live preview that
was already open and checked initial, populated, empty and reset samples.
See var/studio-search-editor.json. Scoped axe found no violations in the
rule dialog or sample controls. No overflow at 390 and 1440 px. Two
interrupted session fetches and a hydration warning about a transparent
caret during screenshot capture were observed in the development browser.
Temporary actors, article, search document and layouts were removed.

Withdraw scoped designs or replace the new conditions and bindings before
downgrading. No schema change. A previous reader cannot use these targets.

## Exact category archive rules

In the Theme Builder display rules, choose either one category or its
whole branch for Journal and Shop archives. An exact match outranks a
branch even when its numeric priority is lower. A matching exclusion
disqualifies the template. The editor blocks a missing category choice.
The category name, path and link can also supply archive widget bindings.
The owner keeps the listing and its controls. The archive has no single
entry for item visibility conditions.

On cec0e107 two scoped archive tests and site-identity-homepages passed
with isolated PostgreSQL. Checks include selection, ancestry and exclusions,
section-specific publication denial, active permissions, mixed defaults
and withdrawal. TypeScript and architecture passed. React Doctor analyzed
all four React files without errors and reported 19 warnings on the
template editor and public listing routes, including complexity, metadata
and request handling.

Chromium on mobocom-app:3000 set each category-only condition in the
authenticated editor, checked that saving required a category, saved
and reopened the rule. No scoped axe violations or dialog overflow.
Guest checks covered 36 combinations across both owners at 1440 and
390 px. One shared template included only two fresh branches. The exact
rule won at the parent, children retained the branch design, unrelated
categories stayed native and withdrawal restored the previous layout.
An exact exclusion left the child design intact. All 20 rendered designs
exposed the expected heading and category path link. The native item
link remained visible. See var/studio-archive-precedence.json. Temporary
data was removed. The unrestricted site defaults were left alone.

Before downgrading, remove new exact conditions or withdraw the affected
layouts. Older readers skip unknown condition targets. No migration.

## Per-field appearance in a form widget

Choose a specific form, open ظاهر هر فیلد and select a labeled field.
Each placement stores only a slug and up to 60 IDs with checked widths,
label sizes and control edges. The selected picker result supplies labels
and IDs only. Other results retain their original shape. Hidden fields,
non-input copy, fixed costs and totals stay outside this list. The editor
clears field styles when the selected slug changes. Missing fields are
inert. Use the individual reset, all-field reset or the whole-form reset.

The parser and picker on de416fe9 passed 90 Forms and builder tests and
the isolated PostgreSQL form-picker scenario. The latter checked access,
selected rows inside and outside search results, hidden values, choices,
draft creation and the module switch. Subsequent edits affected the
inspector and styles only. Review identified checkbox captions and choice
boxes that needed separate selectors. The final a3bf5906 passed TypeScript
and architecture. React Doctor completed six files with zero errors and
eight warnings in the inspector and renderer.

Authenticated Chromium on mobocom-app:3000 used a draft with two copies
of one published paid form. In one copy the input had a 16 px radius
and 14 px label. The other copy had no field override. One-question mode
kept full width, retained an answer across steps and respected reduced
motion. Classic mode showed six columns of twelve at 1440 and full width
at 390, with zero field overflow. The scoped panel had no axe violations.
The first reset left an empty key in the editing document. The corrected
run verified key removal, inheritance of the block underline and a full
reset after applying a new width. No public Forms or payment request
was attempted. See var/studio-form-fields.json and var/studio-form-fields.png.
The development server reloaded during early runs. One interrupted
temporary fixture was removed separately after verifying its creator.
The final run removed its own fixture.

Checkbox styling, specialist controls and the separate all-field button
were not exercised individually in Chromium. Revert the selected picker
projection, inspector and render changes together to withdraw support.
Shared form records and existing responses require no rollback.

## Category links and item template precedence

The existing picker offers Category path as text and Category link as
an address for articles and products. Both reuse the breadcrumb owner.
The standalone dynamic block also accepts the link. Missing categories
use the authored fallback. Keep both fields out of reusable loop cards.

Candidate 1d3cfd0c passed TypeScript, architecture boundaries and 59
interactive tests. React Doctor completed five files with no errors
and eight warnings for component complexity, size and sequential reads.
Authenticated Chromium verified both selections in the saved button
inspector. The scoped axe check had no violations. The first screenshot
lost its element during a development reload. The completed run captured
the inspector on the page and exercised both destinations.

In var/studio-public-item-category.json, 36 guest observations cover two
owners, two widths (390 and 1440 px) and nine states. The native page
showed its title and content. A category rule applied to a fresh child
category. An exact rule superseded it. A second item stayed native until
assigned a separate design and then showed the manual label and URLs.
A manual selection on the first item superseded the exact rule. Clearing
the selection restored that rule. Withdrawing the exact design revealed
the category design. Withdrawing the category design restored the native
view. Each applicable state preserved the path and both link destinations.
All public pages had one visible native heading, no editor markers and no
horizontal overflow. The run used PostgreSQL on mobocom-app:3000, removed
its login, sample records, categories and layouts, and kept the defaults.
It checked href values, without testing the archive results or purchases.

Withdraw the projections, field definitions and editor changes together.
Manual button values remain in the document. No migration is needed.

## Public profile statistics

Eight text-only choices join dynamic values, text bindings and display
rules. Celebrity profiles expose film and series, album and song counts.
Studios expose separate game and software counts for development and
publication. The studio review archive exposes the approved total.
Only the owning route supplies values. Zero counts as present. A missing
field uses the manual fallback. These fields are unavailable to loop cards.

A connected regression first reproduced a public celebrity reachable only
through a group-restricted album. The card, directory selection, collaborator
query and score refresh now use the same liveTrack predicate as the profile
picker. The isolated visual-studio run verified hidden tracks, a restricted
credit, collaborator exclusion and a mixed public/private count. The separate
celebrities integration checked sync, directory filtering, split and join.

On 314f08ac TypeScript, architecture and 58 interactive tests passed. React
Doctor completed four components with no errors and two complexity warnings.
Authenticated Chromium inspected the eight choices with zero scoped axe issues.
Guest Chromium made 24 checks on synthetic celebrity, studio and studio-reviews
routes at 1440 and 390 px. Each route showed its owner heading once without
overflow. The exact rule supplied the expected title, counts, zero-value
visibility and fallback text. A second record stayed native and withdrawal
restored the original view. The review archive had no approved reviews.
The harness removed its temporary profiles, works, templates, reviews test
context and login. See var/studio-public-profile-values.json. A development
memory restart occurred during compilation. The harness retried the affected
navigation. Shared rules and production caches were outside this scenario.

For rollback remove the picker and field projections together, keeping the
album visibility fix. Existing designs retain their manual text. No migration.

## Preview loading and transfer

The existing frame review reads navigation and resource timings only on
request from a matching preview. No URLs or response content enter the
report. The resource count excludes the document while transfer includes
it. Entries with zero or missing transfer size are counted separately.
An unavailable measurement cannot trigger a budget warning. Resizing keeps
the original navigation timing. Development code, caching, privacy restrictions
and the browser's resource buffer affect the figures.

On a5b197fd container TypeScript, architecture, 58 interactive tests and
isolated PostgreSQL visual-studio passed. The review component's React Doctor
scan completed with zero findings. Authenticated Chromium at localhost:3000
read 681 ms to first byte, 1660 ms load, 6945 KiB and 25 resources on one
development fixture. The dialog matched the browser entries. Images, media,
external traffic and selected background requests were blocked in the harness.
These values are evidence for the measurement UI only. The fixture checked
legacy limits, Persian and Arabic digits, above-budget flags, persistence,
reset, stale frame rejection, inspector navigation and zero design writes
during review. At 1440 and 390 px there were no scoped axe findings or
horizontal overflow. See var/studio-frame-browser.json. The temporary records
were removed. Rollback restores the previous scanner and limits UI. Previous
versions ignore the extra browser preference fields.

## Team notes

In live preview, open **یادداشت‌های تیم**. The layer picker uses the
navigator's section, column and widget paths. New threads require a saved
design. A reply belongs to its root. Any authorized editor can resolve or
reopen a thread. Authors can remove their own entries, with replies removed
before their parent. Earlier revisions remain readable but have no automatic
jump to a potentially reused ID. Refresh is explicit. A stale submission
keeps the editor's text available for another attempt.

The private GET and POST route at `/api/admin/builder/reviews` checks
the page-builder module, the native owner, its editor permission and active
placement permissions. POST checks origin and serializes changes against the
current version. The discussion is limited to 80 entries of 800 characters.
The metadata audit excludes message text. Removing a CMS page or template
clears its own review key. Unavailable owners cannot open discussions.
Rollback can remove the dialog and route while retaining the settings
exclusion and stored discussions. No migration or publication is required.

On candidate 125ba464 the isolated non-root PostgreSQL builder-reviews
scenario passed simultaneous first writes and replies, stale revision
rejection, author-only deletion, permission and origin denial, private
draft exclusion, module-off handling, settings isolation and template cleanup.
TypeScript and architecture passed. React Doctor completed all three
components with no errors and 14 warnings, including complexity and
loading-state cleanup in the dialog.

On c55f4d32 the authenticated Chromium run on mobocom-app:3000 used an
unassigned template. It saved a column note, displayed markup as text,
produced a real version conflict with a second request, refreshed with the
response intact and posted it. Resolve, reopen, reply removal and return to
the inspector passed. The page-builder response and preview omitted the
reply. After correcting desktop hover contrast the dialog had zero scoped
axe violations and horizontal overflow at 1440 and 390 px. See
var/studio-review-notes.json. The harness filtered development rebuild
messages and cleaned up the temporary account, role, notes and template.

## Compose a form in a design

In the live Form block, use the title or slug search. The Forms route
accepts `?picker=1` for a private projection of at most 40 matches plus the
selected record. Only cms.pages can use it. Other editors can still supply
a known slug. POST in picker mode creates an unpublished form, rejects
operation, ID and publication requests, and forwards field definitions,
steps and basic copy to the existing Forms save and audit path. No answers,
handlers, webhooks or billing settings are sent to the picker.

The deferred composer uses the same palette, field inspector, conditional
rules and steps as the main Forms screen. The first multi-step action now
creates distinct IDs. Designers preview their draft before linking it.
Form creation and document history are separate. Undoing the link leaves
the Forms record available. The existing renderer still resolves only
published forms. The preview layout wraps shared and nested forms in
FormPreviewScope. See the [Pay handoff](MOBOCOM_PAY.md#studio-form-preview-isolation--2026-12-31).

An optional formAppearance property stores a bounded JSON string. The
site domain filters string leaves, projects the Forms style through
normalizeStyle and selects additional controls from enumerated options.
The renderer makes a shallow copy for the selected style. Input edges,
label size, button shape and alignment and step motion apply to the open
form inside this frame. Conversation mode uses its own progress bar.
Reset omits the property on save. Older designs inherit the shared form.

Local candidate e29ef78e passed TypeScript and architecture, all 35 tests
in scripts/forms.test.cjs and isolated PostgreSQL form-picker for the API.
React Doctor completed eight files with no errors and 22 warnings in
editor, inspector and Forms Builder. Authenticated Chromium on mobocom-app:3000
verified search, selection, reset, simulated 503 and retry, a conditional
second step, preview without sending, draft-only creation, the selected
manager link, slug-only binding and a 404 on the unpublished endpoint.
The dialog at 1440 and 390 px and the inspector after resizing had zero
horizontal overflow and zero scoped axe issues. See var/studio-form-picker.json.
The harness filtered development reload events after an earlier dev server
memory restart and removed its synthetic user, template and form.

Candidate c9bda556 passed container TypeScript, architecture, 54 builder
and 35 Forms tests. The four-file React Doctor review had no errors and
eight warnings in the existing inspector and renderer. The authenticated
Chromium probe on port 3000 duplicated a paid form, saved an appearance
on only one copy, checked the class and computed control styles, moved
forward, went back with reduced motion, recovered the entered value and
removed the override with reset. No public Forms or payment call was
attempted. The inspector had zero scoped axe findings and no horizontal
overflow. See var/studio-form-appearance.json. Filter development reloads
after login while preserving the initial handshake. A memory restart and
reloads interrupted earlier probes. All temporary records were removed.

Rollback can restore the prior inspector and API together without a data
migration. Retain the preview guard and step fix. Existing slugs remain
readable. Review draft forms in Forms before deciding whether to keep them.

## Extend starter selection to every frame registry

Destination settings now expose compact starter metadata for archive,
search, not-found and every public surface as well as article and product
frames. The server reads OWNER_FRAME_PRESETS or SURFACE_PRESETS directly.
General template creation passes the selected preset to the existing route.
Exact surface item drafts do not accept a starter field, so their existing
destination preset and copy path remain unchanged. No new preset catalog or
schema was introduced.

Candidate 9f856ef passed TypeScript, architecture and isolated
site-identity-homepages. The connected check verified one starter for
archive, search, not-found and content-page after the correct permissions
were present. Chromium on mobocom-app:3000 checked article, product,
archive, search, not-found and content-page pickers at 1440 and 390px with
zero overflow and zero scoped axe violations. Fixtures were removed.

## Choose a starter for article and product drafts

The homepage settings response now includes compact starter metadata for
single-post and single-product destinations. The selector shows the
existing bundled catalog with rows of column proportions and descriptions.
The createEntryDraft action accepts a starter only for these destinations,
validates its ID against the server catalog and writes the exact document
under the selected record. Surfaces continue using their own destination
preset. A copyRevision always wins and cannot be combined with a starter.

Candidate 782f25e passed TypeScript, architecture and isolated
site-identity-homepages. The connected check created temporary article and
product records, chose the second starter, compared the saved document to
the bundled source and removed all fixtures. Authenticated Chromium on
mobocom-app:3000 checked 14 article and 3 product starters, desktop and
390px RTL layouts, zero horizontal overflow and zero scoped axe violations.
No existing template or default was published. React Doctor reported zero
errors and two existing DefaultDesign warnings. Screenshots are in
var/studio-entry-starters-single-post-390.png and
var/studio-entry-starters-single-product-1440.png.

## Keep the selected record when opening a shared design

The inspector's active editor link carries a sample entry key. The editor
loads the usual authorized metadata. If a requested key is missing from
the initial window, the server checks the owner's visibility and template
conditions and appends an eligible example. The initial order stays intact
for reset. The editor shows an automatic-preview notice for a missing
record. The iframe rechecks through resolvePreviewTarget. No saved state
changes. Revert the link, editor and lookup together to remove this behavior.

Candidate 0d4ed640 passed TypeScript, architecture and isolated PostgreSQL
site-identity-homepages including a record beyond 40, duplicates, withdrawal
and rule mismatch. Authenticated Chromium on mobocom-app:3000 opened the
second record of a two-record CMS template, checked the actual iframe,
reset to the first, and passed scoped axe on the sample controls. The
temporary publication was withdrawn, guest pages restored and fixtures
removed. React Doctor scanned two components and reported 11 warnings in
BuilderEditor and zero errors. This browser check covers desktop CMS only.

## Use the active template as an item draft

When the winning template is published and has a stored document,
the inspector includes a revision for this record and design. POST
entry-draft can now send copyRevision. The server resolves the winner
again, compares the record and version, then reads the stored source
revision and index in the serializable write. The new draft receives
only its exact rule. Editor autosaves, placement and publication are
excluded. The audit event records the source ID. Without copyRevision
the destination preset remains the starting point. Reverting the change
leaves created drafts editable as ordinary templates.

Candidate 78699096 passed TypeScript, architecture and isolated PostgreSQL
site-identity-homepages, including changed source, changed winner, draft
and default isolation. React Doctor scanned three components with zero
errors and two existing DefaultDesign warnings. On mobocom-app:3000,
authenticated Chromium copied a temporary published exact CMS template,
confirmed the original stayed active and opened the draft with its owner's
content. Withdrawal, guest restoration, fixture cleanup, panel axe and
RTL at 390, 820 and 1440 passed. Shared-source copying was checked in
PostgreSQL. The new browser scenario covers CMS only.

## Inspect the active layout and exact alternatives

On demand, GET /api/admin/homepage with samples and designsFor reuses the
same authorization and eligible public record selection as creation.
The article and product probe resolves explicit choices and rules. Other
destinations use the public surface resolver, including its fallback.
The inspector returns the source and minimal edit metadata for the winner
and other templates limited to one exact include. Editing the winner
can affect other pages. Direct designs have no template link.

Candidate d356e9af passed TypeScript, architecture and isolated PostgreSQL
site-identity-homepages including permission failures, product, post and
CMS choices. React Doctor reported zero errors and two existing warnings.
Authenticated Chromium on mobocom-app:3000 covered a CMS draft, switch
between records, exact publication, withdrawal, fallback and editor preview.
Both guest pages were restored and fixtures removed. The sample panel
passed scoped axe and RTL width checks at 390, 820 and 1440. Browser
evidence for the inspector covers CMS only. Reverting removes this read
path and panel without changing stored documents.

## Create a draft for the selected public example

PublicSamples offers a scoped draft on the 21 destinations that expose
public records. POST /api/admin/homepage accepts action entry-draft,
the destination ID and the selected entry key. The site manager checks
settings, page and destination permissions before the owner lookup and
again inside the template write. The public reader resolves the specific
record by ID, including items beyond the first page. The server derives
the preset, name and one include rule. Surfaces use entry IDs. Journal
and Shop use post and product IDs. A private draft, document and audit
event are written in one transaction. Existing assignments, published
rules and defaults are unchanged. Publication remains in Theme Builder.
Reverting removes the shortcut. The resulting templates are normal
conditional drafts and require no migration.

Candidate c9fe3c3d passed TypeScript, architecture and the isolated
site-identity-homepages PostgreSQL suite. It covered public CMS, Journal
and Shop entries, denial by origin and section permission, unpublished
or restricted records, auditing rollback, forged status and conditions,
and unchanged active designs. React Doctor scanned both TSX files
without skips or errors. Two findings remain in DefaultDesign for
complexity and fetching in an effect.

Authenticated Chromium on mobocom-app:3000 searched for two temporary
CMS pages, chose one with the keyboard, created one draft and opened the
correct entry in the editor. Both guest views stayed native and the
default selection was unchanged. Scoped axe and RTL bounds passed at
390, 820 and 1440 px. The actor, pages and draft were removed. See
var/studio-exactdraft-browser.json. The other destinations share this
flow but have no individual browser receipt for draft creation.

## Media detail visibility and exact rules

On 10f1e969 guest Chromium reproduced a movie page with an invisible
native heading when its owner slot sat in a zero-opacity section. See
var/studio-public-media-repro.json. DesignSurface now selects the detail
policy for a current media entry. ownerSurfaceDoc skips a fully
transparent section, column or block before selecting the first suitable
owner slot. Without one, the normal body renders below the design.
Visible motion effects and stored styles survive. Reverting restores the
old placement behavior without a data migration.

Candidate 1a5d31f4 passed six site-identity-homepages cases, its isolated
PostgreSQL suite, container TypeScript and architecture. React Doctor
checked DesignSurface without skips or findings. Guest Chromium on
localhost:3000 verified 36 views across movie, series, track, album,
game and software. The exact and nonmatching pages were checked at
390 and 1440 px. Each included the native heading once. Only the target
showed the design and bound title. Baseline and removal used 1440 and
390 px respectively. The movie and track had transparent sections, the
album had two slots and the game had none. No horizontal overflow or
editor markers were observed. The temporary records were removed.
See var/studio-public-media-precedence.json. This exercise changed no
defaults. Real touch devices and additional engines remain unchecked.

## CMS public template precedence

On application revision 795c0b45 the local authenticated template API
published two temporary content-page frames. The shared include-all rule
excluded all seven pre-existing pages. The exact rule matched one of two
temporary public pages. Guest Chromium at 390 and 1440 px rendered only
the expected design for each. Removing the exact design exposed the shared
one. With both designs withdrawn, both pages regained the native view.
All eight observations returned HTTP 200 with native copy once, no editor
markers checked by the scenario and no horizontal overflow. The local
receipt is var/studio-public-cms-precedence.json (06475859). Temporary
pages, templates and the actor were removed. No production data was used.

Test-only candidate e8336d0f added the removal and republication sequence
to site-identity-homepages.connected.cjs. The isolated PostgreSQL check
passed with a general default without exclusions and verified the native
page content was intact. No runtime change or data rollback is required.

## Edit visible button destinations with their labels

CanvasText collects only rendered anchors with an allowed literal label.
The editor uses the stored destination because routing aliases and language
editions can change the rendered URL. Builder validation supplies URL limits
and accepted local paths, fragments and HTTP(S) addresses. Only unique
section anchors appear in the picker. A label with a bound destination can
still be edited without changing the binding. The link is shared by both
languages. Slides and pricing retain raw positions and the 600-unit row limit.
Other labels use the widget URL rule. The original widget, row source,
visible fields and file size limits are checked before one undoable patch.
Unedited legacy destinations remain untouched. No schema, API or public
defaults changed. Reverting removes the dialog controls and keeps the data.

Local candidate 06475859 passed 57 interactive tests, the unsafe document
link regression, container TypeScript, architecture and isolated PostgreSQL
visual-studio checks. React Doctor analyzed CanvasText without warnings,
errors or skips. Authenticated Chromium on mobocom-app:3000 confirmed
bound destination exclusion, invalid URL rejection, selecting a named
section, editing two links and a label, keyboard apply, atomic undo and
redo, slide secondary URL, pricing cancellation and edit, draft/save
parity and unchanged kit. The temporary actor and draft were removed.
Scoped axe reported no violations or horizontal overflow in the RTL
dialog at 390, 820 and 1440 px. See var/studio-canvaslinks-browser.json.
Hero, linked image and notice pairing have unit coverage only in this run.

## Active slide and filtered photo editing

BuilderSlides retains the raw row for the active slide in the editor.
The embedded preview starts paused, accepts arrows, dots and playback
controls, and pauses when opening an editor. When a title-only slide
loses its last title, the active position stays inside the visible list.
PhotoCollection retains original positions across filters and opens
PhotoViewer immediately. Only the outer draggable editor block exposes
the viewer's editing actions. CanvasText checks the current marker and
visible fields again on apply. CanvasImage compares the full source,
including for resized thumbnails. The existing asset check and document
history handle the change. Reverting removes the controls and leaves the
ordinary row fields readable. No migration or public defaults changed.

Local candidate 9289016f passed 55 interactive tests, two focused slider
and showcase tests, architecture, container TypeScript and isolated
PostgreSQL visual-studio checks. React Doctor covered eight TSX files
without skips or errors, with five warnings on complexity and a list key.
Authenticated Chromium on mobocom-app:3000 verified standalone playback
and hidden editor actions, active slide navigation, two labels in one
edit, stale slide rejection, adding a background, clearing the last
text-only slide, adding and changing titles, filtered duplicate images,
crop focus, keyboard entry, undo, redo and exact draft/save parity.
The kit stayed unchanged. Scoped axe found no violations on the viewer
toolbar and image panel. The panel fit RTL at 390, 820 and 1440 px.
The temporary account and template were removed. See the local receipt
var/studio-canvasslides-browser.json. Physical devices and other engines
remain unverified for these interactions.

## Indexed gallery and carousel pictures

BuilderRenderer preserves raw positions for preview markers while the
rendered order still controls loading and masks. Gallery thumbnails use
SiteImage, so the editor checks the enclosing full-size link against the
document. Carousel pictures use the image source and keep each slide link.
Clicking the slide caption selects the same row as its picture. The toolbar
also offers original row numbers and moves the selected image into view.
Only the preview bridge carries row positions.

CanvasImage applies the existing page-builder file verification to the
selected row. The immutable widget and preview marker must still match.
The shared row reader and parser limits reject malformed arrays, long
addresses and oversized escaped lists. PhotoFocusField is shared with
the inspector. The library crop sample uses the frame ratio and focus.
The actual mask stays on the canvas. No migration or public assignment
is required. Reverting keeps the selected file and focus in ordinary
row fields. Filterable galleries and the animated slideshow have separate
interaction models.

Local candidate 96b6a063 passed 54 interactive tests, container TypeScript,
architecture and the isolated PostgreSQL visual-studio check. React Doctor
covered all six TSX files with no skips or errors. It reported 20 warnings
including complexity in PictureEditor. In authenticated Chromium on
mobocom-app:3000, var/studio-canvasgallery-browser.json records a real
resized cover, duplicated pictures after an empty row, square and wide
crops, keyboard selection, caption activation, undo and redo, and matching
draft and saved data. The crop panel had zero scoped axe violations and
no horizontal overflow at 390, 820 and 1440 CSS pixels. A dev restart
interrupted the first load. The successful run checked image decoding
and completed native keyboard selection with Enter. Fixtures removed.
Physical touch and screen readers remain unverified.

## Replace an image in the live preview

CanvasImage and CanvasText use the same currentSnapshot and
editablePreviewRoot checks. A double-click sends only the widget ID.
BuilderRenderer marks the picture or placeholder for an editable image
or hero. A hero without artwork is selectable from the toolbar. Nested
templates and bound sources do not receive markers. Selection uses
LibraryDialog and its renderSelection slot for local library images.
The media dialog owns keyboard input while open.

The existing POST /api/admin/page-builder now accepts the read-only
canvas-image action with pageId, assetId and revision. It checks request
origin, the page and its active placements, then the library actor and
the physical file through selectedLibraryImages. A stale or archived
asset cannot supply a replacement. The editor compares the returned URL,
rendered source, frame, element and original widget before applying one
patch. Closing or changing a selection cancels a pending check. A bound
alt field and its fallback are preserved. Neither the library record nor
the document format changes. Reverting this slice leaves ordinary image
and hero fields available in settings.

On 2026-12-31 the 53 interactive tests, TypeScript in mobocom-app,
architecture and the isolated PostgreSQL visual-studio check passed.
The latter covers stale revisions, invalid origin, wrong page permission,
unexpected URLs, missing files, archived images and changed kinds.
React Doctor analyzed four TSX files without errors or skipped checks.
Twelve warnings remain in the existing large editor and renderer.
The first Chromium run found a contrast failure on the primary action
outside the admin shell. The final CSS uses the admin action colors.
The same application logic plus that CSS passed authenticated Chromium
on localhost:3000, candidate 532cd9e3. The receipt is
var/studio-canvasimages-browser.json. It covers stale-frame rejection,
keyboard selection, linked masked artwork, image and alt undo/redo,
bound source and alt, image and hero placeholders, draft and save.
The selection panel had no scoped axe findings or measured horizontal
overflow at 390, 820 and 1440 CSS pixels. The template was private and
cleaned up. Touch hardware and screen readers remain unverified.

## Structured text on the canvas

BuilderRenderer retains the raw array position before filtering invalid or
empty entries. React keys still use the original entry and its occurrence.
Only a top-level editor preview gets row markers. The allowlist in
builder-canvas-items.ts covers eleven widget types. Language selection
mirrors each renderer. The parent resolves marker keys against the current
document and checks rendered text, layer ownership and the preview frame.
FAQ and accordion summaries can toggle in preview. An answer belonging to
a visible FAQ question can be selected even while collapsed.

CanvasText groups the fields by row and marks pending edits. A single
patchWidget writes all accepted changes. Any stale list, missed field or
over-limit edit rejects the entire patch. The maximum lengths come from
the same domain module used by draft and page submission. No IDs, markup,
schema migration or public assignment are added. Reverting this slice
leaves ordinary items and headings editable in the inspector.

Local candidate 358063a5 on mobocom-app:3000 passed 104 tests from
builder-interactive and builder, container TypeScript, architecture and
the isolated PostgreSQL visual-studio check. The original style assertion
had drifted from the section clock argument and now checks it explicitly.
React Doctor checked all three changed TSX files without skips or errors.
Its existing BuilderRenderer complexity warning remains. The local
var/studio-canvasrows-browser.json run used a disposable private template.
It checked duplicate card headings, combined heading and row changes,
undo, redo, FAQ keyboard and mouse controls, fallback, cancellation,
filtered accordion indices, actual draft and save, and unchanged kit.
The RTL dialog had no measured overflow or scoped axe violations at
390, 820 and 1440 CSS pixels. Physical touch and assistive technology
remain unverified.

The extended var/studio-canvasrows-full-browser.json run on the same
candidate changed at least one field in each of the eleven types and
compared the saved document with the draft. It passed after warming
the draft route and allowing the Next development handshake and updates.
Earlier retries encountered a dev-server memory restart, a client reload,
and stalled hydration or frame refresh when suppressing dev messages.
Each run cleaned its own fixture. The local app retained the same
database, storage, settings and public assignments.

## Edit literal text from the canvas

The existing preview bridge sends a widget ID and a field key on double
click. The editor checks the message origin, iframe identity and page,
then uses the same snapshot and layer ownership checks as Preview Review.
The toolbar also opens the dialog for a selected text-bearing block. The
dialog is in the editor viewport and accounts for iframe scaling. An edit
requires the same current rendered root when applied.

BuilderRenderer places inert field identifiers only in editable preview
content. The standalone private preview cannot send edit commands and
comparisons have no bridge. Public pages and nested templates receive no
copy markers. Authoritative values come from the document. The allowlist
covers heading, hero, CTA, button, image label, icon box and notice.
The literal field uses the preview language and the existing document
length limit. No HTML, binding source, URL or structured field is accepted.
Rich text, hidden and empty elements stay with the inspector.

The dialog commits all its changed fields through patchWidget as one
editor change. Existing undo, private draft, revision, permissions and
manual save paths remain authoritative. Reverting these changes removes
the shortcut and preserves edits in the standard document. No migration.

Candidate eba31856 passed container TypeScript and authenticated Chromium
on mobocom-app:3000. The editor rejected a mismatched frame marker, kept
Escape non-mutating, applied a hero title and button label in one undo
step, redid the edit, retained the link and English fallback, escaped
literal markup and saved the private draft as the final document. A
dynamic heading and rich text had no markers. RTL at 1440, 820 and 390 px
had zero dialog overflow and no scoped axe findings. The real kit stayed
unchanged. The synthetic user and template were removed. React Doctor
checked four files with 12 warnings, zero errors and no skipped files.
The 50 interactive tests, architecture and isolated visual-studio PostgreSQL
passed on 506960c1 before a local state initialization cleanup. Review
confirmed the guard and language behavior. Browser coverage does not
extend to every widget.

The same eba31856 source passed a public CMS page check in Chromium on
mobocom-app:3000. Two synthetic local pages had distinct native content.
The authenticated builder saved a content-page design with a heading and
an owner slot. Before publication the first page had no wrapper. With
the template published for that page ID, it had one unique heading and
one wrapper at 1440 and 390 px. The second page had neither. Both retained
their own content once, with no horizontal overflow or editor markers.
Returning the template to draft restored the first page's prior view.
The pages, scoped template, actor and role were removed. The site default
was untouched. The isolated site-identity-homepages PostgreSQL scenario
separately verified default and exact selection. Their combination has
not been observed on public routes in a browser.

## Preview a shared style restore at independent widths

Revision history stores direct style values. The old sample omitted
inherited fields, even though a restore keeps the current parent. The
comparison now runs the stored values through readLinkedStyles with
the current ancestors. Both compact samples resolve font size and padding
at the chosen widths using the selected layer's style limits. The result
excludes local visual overrides and range overrides. It does not attempt
to simulate line breaks in a full-width document.

The inspector submits expectedReview along with the existing child version
on restore. The kit transaction compares the ancestor versions, palette,
type settings and kit breakpoints before appending history or auditing.
Unrelated style edits leave the review valid. Earlier clients without this
optional field retain their single-style version check. The operation
does not persist preview widths, change a parent or rename a style.
Revert this slice to return to the old samples. No data rewrite is needed.

Candidate 740982dc passed six focused tests, container type checking,
architecture and the isolated visual-studio PostgreSQL scenario. It
reassigned a child to another parent, rejected a stale restore without a
revision and matched a fresh preview to the saved values. React Doctor
checked three components with two complexity warnings and no errors or
skips. The browser found a preset hover contrast issue. After the CSS fix,
candidate a5e36a4a passed authenticated Chromium on mobocom-app:3000
at 1440, 820 and 390 px with no panel overflow or scoped axe findings.
Tests covered Persian digits, 540/541 px boundaries, independent and
synchronized widths, palette inheritance, invalid input and stale review.
Browser-only kit responses protected the real site appearance. The
temporary user and template were removed.

## Inspect saved links before editing a shared style

GET kit with styleUsage and an optional after page ID is an on-demand,
private no-store operation for settings managers. The server reads the
current style family including archived descendants. It finds candidate
keys in batches, excludes personal and legacy drafts and library data,
applies permFor and the published template placement permissions from
the current theme index, then reads only authorized documents. The
parser counts links on sections, columns and widgets in visual mode.
Display rules and overrides can reduce actual visual effects. The report
does not trace other designs that embed a listed template. It sends no
document content or counts for inaccessible designs.

Each page contains up to twelve matching designs in key order. The next
cursor comes from the last returned row. Refresh after concurrent design
edits. A changed style list invalidates the comparison across pages.
The inspector fetches only on demand. No extra visitor queries, stored
index, schema or data changes are required. Revert the inspector and
the optional GET mode together to withdraw the feature.

Container types, architecture and the isolated visual-studio PostgreSQL
scenario passed on 7ed09891. The scenario checks 15 authorized saved
designs for the owner and 13 for a scoped manager, direct and inherited
counts, text and code false positives, draft exclusion and pagination.
React Doctor checked both components with two complexity warnings and
no errors or skipped files. Chromium then exposed a duplicate React key
when changing or unlinking the style. The key-only correction c63a3a54
passed that flow, on-demand loading, retry, links, stale and empty results
at localhost:3000. RTL at 1440, 820 and 390 had no panel overflow or
scoped axe violations. A real lookup returned 404 for a missing style.
The browser used fixture responses for the populated kit and usage rows.
The temporary user and template were removed and the kit was unchanged.

## Transfer shared style definitions — 2026-12-31

The existing inspector and kit API now support one active custom style
with its active custom ancestor chain. GET styleFile exports direct
values only, in root-first order. PATCH import-style accepts a reviewed
version 1 file and a snapshot of destination IDs and versions. Both paths
require settings.manage. Import rechecks permission, library revision,
capacity and unique names in the setting transaction. The 64 KiB parser
checks every field against the shared visual allowlist. The host creates
each ID, links it to its local parent and records a revision per style
plus a single strict audit. Changes to the palette and queries survive.
Existing links keep their IDs. No migration or page rewrite is involved.

Candidate 3cd525d6 was verified in mobocom-app on port 3000. TypeScript,
architecture, five transfer tests and isolated visual-studio PostgreSQL
passed. The connected test covered authorization, Origin, duplicates,
competing imports, audit rollback, new histories and independent parent
updates. React Doctor analyzed both changed components with zero errors,
five warnings and no skips. Authenticated Chromium covered invalid input,
download, renaming, the inherited background, stale review, retry and
selection with a browser-only kit fixture. The RTL panel had zero overflow
and no scoped axe violations at 1440, 820 and 390 px. The real kit was
unchanged and the temporary user and template were removed.

Rehearsing separate installations and multi-branch imports remains open.
For rollback, detach any new links that should retain their appearance,
archive the copies and revert this slice. Older renderers understand the
existing linked-style format. Never replace the entire site kit to undo
one transfer.

## Scheduled layer preview and guest HTML

The editor supplies an optional canonical UTC displayAt after a local
date entry or a jump to a start or end in the current design. The guarded
preview route sets the sample in the existing request-local audience
context. BuilderRenderer reads that time only for layer projection,
including linked templates and chrome. Comparisons retain the sample and
review checks both the URL and frame marker. Display conditions confer
no authority. The clock cannot move a content release or membership.

The guest cache can reuse HTML independently of Next's dynamic pages.
A controlled request reproduced a cached answer after a boundary.
Public builder roots now include data-mc-page-until with the next UTC
millisecond threshold, including future hidden layers and referenced
designs. The Performance cache takes the earliest such value in the HTML,
checks it before reuse and after a pending render, and bounds warm-up and
stale/error behavior. Pages with a pending threshold send private, no-store
from this cache so a downstream cache cannot extend the display window.
Unscheduled pages keep their previous policy. The marker exposes a time,
without hidden copy, criteria or record IDs. Open pages need a new render
to reflect elapsed time.

Candidate fd8861cc on mobocom-app:3000 passed container TypeScript,
architecture, the isolated visual-studio PostgreSQL scenario and 57
focused display and page-cache tests. React Doctor covered five components
without skips or errors and reported 15 warnings, including the local
form submission and comparison date formatting. The cache test uses a
controlled clock and synthetic origin. Live reverse proxy behavior and a
deployed cache remain unverified. No cache settings were changed.

Chromium var/studio-time-browser.json verified 15 public and authenticated
responses, ignored public overrides, anonymous preview denial, simultaneous
different time samples, linked and direct blocks immediately before and
at start, end, comparison and reset. At 390, 820 and 1440 the dialog passed
scoped axe and width checks. The successful run held development reloads
in the test browser after an earlier run was interrupted. The private draft
version and kit remained unchanged by clock changes. Fixtures were removed.
Both interval pickers copied 241 and 480 after selecting the interval and
pressing Use widths, using a browser-only kit read fixture. A separate
component fixture also submitted both ranges and checked local time entry
and Escape at 390 RTL and 1440 LTR (var/studio-clock-components.json).

Rollback needs no migration. Revert the preview and cache changes together,
clear guest HTML, and bypass caching for scheduled routes on an older reader.

## Layer visibility by viewport width — 2026-12-31

The existing builder document stores an optional widthVisibility in
AdvancedStyle. One mode applies to one through four disjoint, inclusive
intervals. Malformed rules are discarded as a unit. Bulk edits reject
malformed replacements and use an explicit clear action. The style
clipboard keeps the destination rule. Shared styles cannot publish one.
Personalized and device visibility remain independent.

BuilderRenderer adds a marker for the validated intervals, so a reused ID
in another template cannot target a layer without the same rule. CSS only
hides. A hidden source gives the enclosing linked timeline its local view
fallback. The protected widget predicate is shared by layout, inspector
and visibility processing. Owner layers and their ancestors ignore these
rules. Repeating cards still require a permanently visible title.

No migration or site-wide settings change is needed. Revert the slice to
stop applying the field. Older editors drop unknown fields on resave, so
preserve affected documents before editing them on an older version.

The isolated visual-studio PostgreSQL scenario rejected visibility from
shared styles and exercised normal permissions. A disposable guest CMS
page in mobocom-app on port 3000 verified 18 browser widths without
JavaScript, including tablet intersection, section, column, widget and
linked timeline behavior. Removing the document restored the original
body. The fixture was removed. The local receipt is
var/studio-widthvis-public.json. Later changes only affected the admin
editor and its tests. This direct document check does not cover shared
surface-default precedence.

The final authenticated Chromium run (var/studio-widthvis-browser.json)
on candidate 1cbf64ce59d017e3b7fd97c49abb97c6fdc349f1eb6f6328a80c9595ba473c7b
covered Persian digit entry, overlap, editing, clear, undo and redo,
selection of a hidden block, both modes, 11 live width checks, explicit
save and reopening, mixed selection review, source reset on selection
change, copy, batch edits, untouched siblings, preserved kit and 18 saved
preview widths. The dev server reloaded an earlier attempt. The harness
held HMR updates during interactions after hydration on the final run.
Scoped axe and overflow checks at 390 and 1440 passed for single, mixed
and uniform panels. Temporary user, role and template were removed.
Focused range, bulk, interactive, architecture and container TypeScript
checks passed. React Doctor analyzed six files with no skips or errors
and ten warnings in the existing inspector and renderer components.

## Named viewport intervals in the design kit — 2026-12-31

BuilderKit.intervals stores up to eight named ranges. Names are trimmed,
unique without case differences, bounded to 32 characters and free of
markup/control characters. Widths are whole inclusive values from 241 to
2559. Overlapping presets are allowed because they are labels for reusable
numbers. validateKitIntervals rejects the whole list when a row is malformed.

Style and visibility range forms use IntervalPicker. It copies numeric
endpoints into the current draft and does not keep a reference to the kit
name. Removing or renaming a preset therefore cannot alter saved pages.
The kit panel edits intervals beside its other global settings. Appearance
import/export includes the optional interval list with exact canonical
validation. An older file without the optional key preserves the receiver's
intervals. A kit write with an explicit invalid interval list is rejected
before the transactional settings update.

The kit browser receipt is var/studio-kit-browser.json. It created Compact
phone, checked JSON export, selective import, conflict handling, Persian
labels, 390/1440 overflow and scoped axe, then restored the original setting.
The connected visual-studio PostgreSQL scenario checked valid and invalid
interval writes, permission denial, expected-appearance conflicts, readback
and explicit clearing through a palette write.

The existing design-file transfer maps links to styles already in the
destination library. Its versioned file records only shared-style names and layer
inheritance, reviews destination revisions before mapping, rejects changed
parents and preserves local overrides. The focused builder-transfer suite
passed this audit. To create missing definitions first, use the shared
style file controls in the existing kit editor as described above.

## Inspect the current design for a public item — 2026-12-31

Theme Builder uses an authenticated, private, uncached GET on the existing
theme-templates endpoint. The caller needs the matching single-template
permission. The server checks visibility with singleRuleSamples, reuses
the owner contexts, and returns only category IDs, product kind, item ID
and the source and ID of each layout decision. No document is returned.
Manual simulation stays available. An unavailable item clears the live
result. The manager list supplies display names and other matching rules.
Separate magazine presentation styles are outside this layout check.

The stored design resolver now records the existing precedence for
article documents, manual assignments, published rules and defaults.
The product page and probe share productLayout for full product designs
and supplementary content. Both honor explicit or hidden header and
footer choices. Category ancestry now follows a parent map once per
branch and emits IDs in the original order. Revert this slice to restore
manual simulation only. It needs no data migration or settings reset.

The category regression, architecture, container TypeScript and isolated
PostgreSQL site-identity-homepages and visual-studio passed. Connected
cases include cross-section denials, audience withdrawal, category ancestry,
exact and excluded rules, manual and direct designs, hidden chrome and a
matching header rule. React Doctor checked four components without skips,
zero errors and sixteen warnings in the manager, probe and product page.
An offline comparison matched the previous implementation on 400 generated
graphs and covered a 25,000-node chain. On a 1,500-node tree the median of
nine local calls fell from 38.39 to 0.17 ms, excluding database and network.

After an initial development reload, authenticated Chromium checked
both selections before opening anonymous pages. At 390 and 1440 the
probe passed scoped axe and width checks for a two-category article and
a one-category product. The selected body and chrome matched native guest
pages. No published override was observed. Manual mode, stale selection,
retry and route reset passed with zero admin writes. The account was removed.

## Article and product rule targets — 2026-12-31

The template manager and probe resolve article and product names through
the existing singleSamples owner queries. The rule picker deliberately
looks outside the current template's exclusions so an editor can change
an exception. The private preview always applies that template's rules.
The existing post and product permissions gate their respective lookups
and batches of up to 200 label IDs, even when Settings is available.
Archived article templates are omitted. Numeric conditions stay compatible.
The probe still uses the supplied category and kind context. A manual ID
does not grant access. Revert the changes to restore numeric entry only.

The isolated site-identity-homepages and visual-studio scenarios passed
for cross-section denials, selected item recovery, audience withdrawal,
title removal after permission loss, direct pricing and membership.
Architecture and type checks passed. React Doctor completed three files
with zero errors and twelve warnings in the manager and probe.

Authenticated Chromium on mobocom-app:3000 selected each type by slug,
kept the choice during a different search, tested invalid and unavailable
IDs, saved and reopened both draft conditions and searched by card title.
The probe handled both item types and reset on route change. Scoped axe
and width checks passed for both dialogs and probe pickers at 390 and
1440. The test removed both drafts and the temporary account.

## Article and product sample search — 2026-12-31

All 21 record-based destinations now accept title or slug searches in
the default manager. Private article and product previews can also load
matches outside the initial 16. The same singleSamples query applies the
search or selected ID before paging and keeps explicit includes, exclusions,
category ancestry, product kind, access, publication, maintenance, store,
pricing and membership checks. Lookups use the existing template permission
and private, no-store responses. A broad term can still miss entries outside
the bounded window. Narrow the search to a specific title or slug.

The isolated visual-studio PostgreSQL scenario passed for both kinds,
including older records, literal wildcard characters, invalid selection,
category and exact vetoes, membership, direct pricing and closed storefront.
Architecture and container type checks passed. React Doctor completed all
four components with zero errors and eleven editor warnings.

Chromium found a real article and product outside the first 16 on the
existing port 3000 app. The first attempt lost its search when development
hot reload navigated the editor. The retry suppressed reload messages in
the test browser only. It verified both manager links, private iframe
headings, retained choice, reset and rejection after an exclusion. At 390
and 1440 the sample controls had no measured overflow or scoped axe issues.
Preview made no admin writes. Draft, document and revision comparisons
were unchanged. Test-only draft rule changes and the account were removed.
Revert this increment to return to bounded lists. No data conversion or
change to public defaults is involved.

## Record rules in Theme Builder — 2026-12-31

The rule editor and published-rule probe now share public search for
movies, series, albums, tracks, games, software and CMS pages. Search,
preview and labels use recordSamples with the same owner visibility
filters. The existing surface permission guards the read. The legacy
forumScope parameter remains restricted to Forum. Projection returns
ID, title and slug only, with private, no-store caching. Labels load in
batches of up to 200 referenced IDs per surface. The interactive list
keeps 40 results plus the public selection if needed.

Manual IDs on those seven surfaces retain their existing write semantics.
Unavailable entries show a numerical fallback. Only the previous twelve
scopes require an existing public record at save time. An exact ID in the
probe simulates a rule match and cannot authorize access. Revert this
slice to return to numeric editing for these seven types. No migration,
assignment change or stored document conversion is required.

Isolated PostgreSQL site-identity-homepages and visual-studio passed
for selected items outside the first 40, a 41-ID batch, stale titles,
permission and legacy parameter checks, the movie/series boundary,
disabled Cinema and restricted content. Architecture and container
type checking passed. React Doctor checked all three components with
zero errors, twelve warnings in the probe and manager, and no skips.

Authenticated Chromium on mobocom-app:3000 selected and reset all seven
types in the probe. A temporary movie draft checked an invalid number,
an unavailable ID, no results, slug search, selection retained outside a
search, save, title on the card and reopening the rule. Scoped axe and
width checks passed at 390 and 1440. A second pass confirmed the visible
ID label and wider mobile probe after screenshot review. The temporary
account and draft were removed. No published template was changed.

## Public examples for defaults and detail previews — 2026-12-30

The homepage manager now requests a single destination's public samples
through its existing private, uncached GET endpoint. The same manager,
section permissions, owner visibility queries and public route helpers
apply. The request supplies a registry ID and optional search text, never
template conditions. The link opens an actual public record and leaves
drafts, priorities and default assignments alone. A specific rule may win.

The selector supports 21 destinations. Six media detail types and CMS
pages now join the existing searchable editor samples. Owner queries
filter by title or slug before taking 40 rows. A selected result is
looked up again by ID and checked against the template rules on each
preview. The music projection fetches the artist slug for custom
permalinks. Article and product links retain their existing bounded
sample choices. Reverting the slice removes the controls and lookup
without a migration or stored design change.

The isolated site-identity-homepages fixture checked base and section
permission denials, invalid requests, private cache headers, a CMS record
beyond 40 rows, exclusions and withdrawal after unpublishing. Visual-studio
checked article and product links and the movie/series boundary, including
an item becoming restricted. The first candidate passed both. After status
copy and the explicit reviews maintenance check, site-identity-homepages
and container type checking passed again. Architecture passed. React Doctor
checked two TSX files with no skipped checks, no errors and two warnings
in the existing page component.

Authenticated Chromium on mobocom-app:3000 checked twelve destination
responses, one forbidden Forum lookup, second movie selection, no results,
slug search, opening the film detail in a new tab and resetting the choice
on destination change. Scoped axe and width checks passed at 390 and 1440.
The template revision stayed unchanged. The temporary account was removed.

Anonymous Chromium visited the six media and three profile detail pages
at both widths. All nine returned HTTP 200 with native layouts. The
software visit passed on its own after Next development restarted at
its memory threshold. Published overrides remain unverified here.

## Multi-select range editing — 2026-12-30

SelectionRanges uses the existing range editor for matching selections.
For mixed selections it requires an explicit source, shows the ranges
and lists the affected properties. A source with no ranges offers a
clear action. Selection changes reset this choice. The batch operation
validates the selected IDs and ranges and copies only the range list in
one history step. GridPreviewContext now also wraps the batch toolbar.
No renderer, shared kit or storage change. Reverting this slice restores
the individual editor and leaves stored ranges in place.

Authenticated Chromium on mobocom-app:3000 checked source review, the
clear label, changing selection, copy, undo, redo, editing with Persian
digits, removing a range and undoing the removal. At 800 px both selected
headings computed to 46 px. An unselected block, the original tablet
values, motion and the kit were preserved. The PostgreSQL-backed draft
and saved unassigned template matched. Both panels passed scoped axe and
overflow checks at 390 and 1440. The first run caught missing batch preview
buttons. Both temporary fixtures were removed. Three focused batch cases,
architecture and container type checking passed. React Doctor checked
four TSX files without skips or errors and reported 11 warnings in the
main editor. Clearing from an empty source was exercised by the domain
test, while the browser checked the label without confirming that action.

## Custom responsive ranges — 2026-12-30

AdvancedStyle accepts up to four optional non-overlapping viewport ranges
per section, column or block. The domain normalizes whole widths from
241 through 2559 px, reserving one preview pixel on either side. Both
endpoints are included. A gap between adjacent integer ranges at a
fractional CSS viewport uses the underlying style. No extra device state
is stored in kits, motion, grids or visibility. Shared style resolution
retains these local settings. No migration is needed.

StyleRanges stages edits, accepts Persian and Arabic digits, rejects
overlaps and previews both sides of each edge. A confirmed edit creates
one history entry. Range CSS follows regular layer overrides. The renderer
keeps the original inline defaults outside the applicable ranges and
avoids doubling the widget width or vertical padding. A scoped frame rule
lets the widget inherit the selected alignment without an important rule.
The renderer still emits per-layer custom CSS last.

The focused range suite is in test:site. Three new cases and four related
legacy cases passed. The isolated visual-studio PostgreSQL fixture checked
section, column and widget round trips and file export. Architecture passed.
React Doctor covered three TSX files, with three complexity warnings, zero
errors and no skipped checks.

Container type checking and authenticated Chromium on mobocom-app:3000
passed for 2953a3c2. Eight live preview widths and eight saved preview
widths covered adjacent ranges, Persian input, overlap rejection, edit,
remove, undo and redo. The saved check used reduced motion and verified
the original 50% frame became an 80% cell with no inner cap, section
padding changed from 16 to 40/60 px, the column gap reached zero and
default values returned at 931 px. The kit stayed unchanged. The editor
passed scoped axe and overflow checks at 390 and 1440 px. Temporary
records were removed. These are draft and saved preview checks. Public
assignments and other engines were outside this scenario.

Revert the range changes to withdraw the controls and CSS. Older editors
ignore this optional field and may drop it on re-save. Preserve an export
of affected designs before editing them with an earlier version.

## Embedded images during import — 2026-12-30

The design import now includes inline images and media posters using
the shared editorial sanitizer with its existing transforms and allowlist.
The new helper only walks sanitized HTML during design transfer. Ordinary
rendering is unchanged. Data URIs, links, captions and video sources stay
intact. For compatible declarative packages the installed registry owns
image fields. The file cannot declare field types. Only explicit overrides
are mapped. A stale set of image fields requires a new review before any
replacement. Package defaults and scripts stay outside this operation.

Nine transfer cases, architecture and container type checking passed.
The disposable PostgreSQL visual-studio scenario exercised an inline image
and slideshow using the same library pick. The package-command scenario
checked the actual installed component definition and stale field rejection
with a synthetic library lookup. Its fixture now exports the permission IDs
of its existing plugin, matching the generated catalog contract. React
Doctor checked two TSX files with no skipped checks, zero errors and five
warnings. Revert this slice to retain ordinary structured image mapping
without embedded images. No migration or shared setting change.

Authenticated Chromium on mobocom-app:3000 mapped five uses of a single
image including a video poster and inline picture, kept the href, alt and
playable source, saved a personal draft with a linked style and undid the
insert. The review passed scoped axe and overflow checks at 390 and 1440.
No remote source request or library write occurred. A stale revision
returned 409. The test browser filtered dev-server reload messages after
an interrupted navigation. The temporary page and account were removed.
Installed package mapping was covered outside the browser.

## Replacing images during design import — 2026-12-30

Design files v1–v3 use the existing review and personal draft workflow.
The server groups exact addresses from typed image fields, masks, list
items and section layers. The editor sends source positions, local asset
IDs and revisions. Media resolves active images with the current library
user, one catalog query and bounded checks of the physical public files.
No supplied path is fetched. Replacement is simultaneous and the result
must round-trip through submission validation. Maximum 256 choices per
insertion. Unselected image references remain unchanged. Rich text and
package settings are outside this first set of typed fields.

Eight focused transfer cases passed. The isolated PostgreSQL run checked
the real library, page guards, Origin, revision conflict, missing blob,
archive and wrong kind. Container tsc and architecture passed. React Doctor
checked three TSX files without skips, zero errors and five warnings.
Authenticated Chromium on mobocom-app:3000 exercised review of six sources,
pagination, local library selection and reset, focus return, a stale 409,
three uses mapped together with a shared style, draft persistence and undo.
No requests to the source host, library mutations or scoped axe violations.
No overflow at 390 or 1440 px. The initial login was interrupted on a dev
reload. Both temporary accounts were removed. No migration or default
change. Undo reverses the insertion. Reverting this slice retains existing
documents and removes the optional mapping controls.

## Public listing baselines — 2026-12-30

See the [71 destinations](../../specs/visual-site-studio/PRO_CAPABILITY_MATRIX.md#public-route-evidence-by-destination).
The earlier preview receipts collectively identify 37 distinct listing
surfaces. A new anonymous Chromium pass on mobocom-app:3000 at 3a447a7b
checked the 15 fixed media and 13 fixed Forum pages, then a public record
for each of the nine scoped surfaces. All 37 had one owner heading and
no measured horizontal overflow at 390 and 1440 px. No
published override credit. No assignments, credentials, fixture writes
or application changes. The test filters media, API and off-site requests.
Revert the manual runner and this record to remove the check.
Use node scripts/studio-public-browse.browser.cjs to regenerate
var/studio-public-browse.json. Add --scoped for the public path discovery
pass and var/studio-public-browse-scoped.json. A targeted rerun accepts
destination IDs.

## Importing named feeds — 2026-12-30

The existing design-file reader adds v3 for linked Journal and Store
widgets. Source query IDs and selector values stay behind. Export requires
known same-type definitions, standard cards and no query overrides. Review
uses empty selections until the editor chooses a destination for every
source. The server checks Journal, Store and maintenance status, validates
the complete map against fresh kit data and applies the existing linkQuery.
This leaves public data predicates, permissions and shared settings intact.
V1 and v2 remain readable. Undo removes an insertion. Reverting the slice
removes the v3 reader and keeps the existing saved widget format usable.

Seven transfer cases, architecture, container type checking and the isolated
PostgreSQL visual-studio scenario passed. A real kit update invalidated a
reviewed choice. The connected scenario also checked Origin, permissions,
module shutdown, selector preservation and unchanged kit data after import.
React Doctor completed two files without skips, zero errors, five warnings.
Authenticated Playwright at localhost:3000 checked the real Journal review
with no compatible destination. For mixed Journal and Store choices the
browser used the production file handler with a synthetic library. It
verified same-type options, both insertion guards, stale response and
combined style and query links saved to a real disposable personal draft.
Fixture removed. No scoped axe violations or overflow at 390 and 1440 px.
No second installation or cross-site media migration was tested.

## Importing linked styles — 2026-12-30

The design file boundary in site/server/http/admin/page-builder now accepts
v1 and v2. Files with known shared styles keep the resolved snapshot plus
names and affected layer groups. Review defaults to detached. Explicit
mapping uses active destination styles only and checks the effective
revision again at insertion. A stale choice returns 409. No library writes,
new permission, schema change or public default change. To roll back an
insertion use undo before saving or recover a revision. Reverting this slice
restores v1 import only. Keep v2 files for a compatible reader.

Six transfer tests (including different synthetic kits), architecture,
container tsc and the isolated PostgreSQL visual-studio scenario passed.
React Doctor reviewed both changed TSX files with no skips, zero errors
and six warnings (five before, plus a key based on the file source index).
Authenticated Playwright on mobocom-app:3000 exercised design, group and
widget downloads, invalid input, review, simulated stale revision rejected
by the real server, mapped and detached insertion, undo and personal draft
sync. The fixture was removed. Review had no scoped axe violations or
overflow at 390 and 1440 px. The optional two-database probe did not run.

## Selective list recovery — 2026-12-30

The existing draft comparison now offers individual items in 13 more list
types, in addition to four photo collections. The shared matcher requires an
unchanged nonempty key unique in each version and the same widget ID and type.
The full row is copied at its current position. Renames, ambiguity and coupled
tables or tabs keep whole-list recovery. Selecting **Items** clears individual
choices. Invalid combinations and silently normalized results are rejected.
No change to stored documents, permissions, revision checks or save endpoints.

Nineteen merge cases passed, along with architecture and container type checks.
React Doctor 0.9.17 completed DraftRecovery without skips or errors and reported
two existing warnings for complexity and lookups. A two-editor local PostgreSQL
scenario on mobocom-app restored one FAQ answer after reordering, kept the other
answer and current order, verified keyboard selection, private staging, undo,
redo, a second conflict and explicit save. No scoped axe violations or overflow
at 1440 and 390 px. The first run was interrupted by dev navigation. Warming
the saved preview and waiting for the editor before selection resolved it.
The temporary template and actors were removed. Reverting these changes
restores whole-list recovery for the newly supported types.

The preview guide now wraps separately from its controls. During local review
the Home API returned a saved builder document and a code-mode draft for the
test session. Both were left in place. On a visual sample at 1440, 1024,
820 and 390 px, the toolbar had no horizontal overflow or scoped axe
violations. Tightening horizontal padding after wrapping the guide reduced
bar height from 151 to 99 px at 1440 and from 212 to 156 px at 390.

## Visitor conditions and preview — 2026-12-30

The inspector adds guest, signed-in and active VIP presentation at all three
layer levels. Public requests resolve the membership owner's viewer only for
conditional designs or possible template dependencies. Public descriptions
use the guest projection. After the existing page-specific preview guard,
the chosen audience is scoped to that React server render, including embedded
templates and surrounding designs. Native slots, authorizations, data queries
and viewer entitlements retain their existing owners. No database changes.

Local evidence on mobocom-app port 3000 used one temporary page whose only
audience rules were in a linked template. Responses carried no-store. Alternating
guest, signed-in and active VIP requests, a public sample parameter, a denied
anonymous preview, concurrent authorized samples and a repeated invalid sample
all produced the expected headings. A private widget change survived switching
audiences and compared correctly against the saved guest view. The fixture was
removed. No horizontal overflow at 1440, 820 or 390 px. Scoped axe found no
violations. React Doctor 0.9.17 analyzed five files without skips, reporting
13 complexity and existing effect warnings and zero errors. Used repository
controls and tokens, with no external Figma frame. Interactive tests passed
47/47, as did architecture, TypeScript and visual-studio on disposable PostgreSQL.
Deployed caching and the full destination matrix remain unverified.

To roll back presentation, clear the audience conditions in the inspector
before reverting. Older readers ignore unfamiliar conditions. Display is
never an access boundary.

## Three-way preview comparison — 2026-12-30

Branch `feat/studio-three-way-compare-1748` adds a Three-way mode to the
existing comparison dialog. It loads the current saved design, the private
draft and one selected earlier history version together. The split can switch
between the draft and historical side, all frames use the existing same-origin
preview contract and scrolling remains synchronized. The existing draft and
history modes are unchanged.

Authenticated browser proof on `mobocom-app:3000` loaded all three frames and
verified the historical selection and synchronized scroll. Existing history
checks at 1440, 820 and 390 pixels passed with scoped axe clean. One dev-only
`render mismatch` console diagnostic appeared during a retry and is recorded
as an evidence gap, while page errors and accessibility violations stayed at
zero.

## Multi-level shared styles — 2026-12-30

Branch `feat/studio-style-inheritance-1748` adds a bounded parent chain for
custom shared styles. A style keeps its direct values separately from the
resolved values returned to the editor. Parent changes flow into descendants,
while a child override remains local. Missing parents keep the child's direct
appearance, cycles are rejected atomically, and API responses retain the
existing shape without exposing storage-only direct values. The linked-style
manager now exposes the parent selector.

Evidence includes the full builder suite, multi-level and cycle unit cases,
connected `visual-studio` PostgreSQL checks and authenticated Chromium on
`mobocom-app:3000` with shared-style history, read-only and scoped axe checks.
Receipt `var/studio-linked-styles-browser.json` records no browser errors or
axe violations. React Doctor remains unavailable because its pinned package is
not installed in the container.

## Shared responsive style breakpoints in the design kit — 2026-12-30

- The global BuilderKit can now store validated mobile and tablet style
  limits. Layers opt in explicitly to follow the kit, while local limits stay
  unchanged until the author chooses the kit source. Choosing local limits or
  applying a bulk local edit detaches that layer. The kit resolver applies the
  shared values immutably, so visibility, grid and motion limits remain owned
  by their existing systems.
- The kit panel edits, resets and saves the shared limits. Appearance export,
  selective transfer and older files preserve the receiver's current limits
  when the older file has no shared-breakpoint field. API validation rejects
  malformed widths and reset removes the stored setting. Design-file export
  resolves followed layers into portable local styles.
- Focused evidence passed with 11 bulk tests, 46 interactive tests and 3
  appearance-transfer tests. TypeScript passed in the executable
  mobocom-app source copy. Connected visual-studio PostgreSQL passed on the
  disposable `mobocom_studio_test_76d5ac28` database.
- Candidate commit `33ba9b22` is in PR #725 targeting `main`.
- Authenticated Chromium on `mobocom-app:3000` checked the editable kit panel,
  shared mobile 510 and tablet 910 widths, conflict recovery, export and
  explicit reload at 1440 and 390 pixels. Scoped axe found no violations and
  the panel had no horizontal overflow. Evidence is in
  `var/studio-kit-widths.json` and `var/studio-kit-widths-*.png`. The fixture
  was removed and the live kit stayed unchanged.
- React Doctor was not available in the container because the pinned package
  is not installed there. This remains an evidence gap. No migration or live
  public default changed. Older builds can discard this optional field when
  saving a kit, so export before editing with an older build.

## Visual content in menu panels — 2026-12-30

- Attach up to ten individual visual templates to main or footer entries
  in one builder menu. Choose compact or wide desktop display, before
  or after the original sublinks. Collapsed and vertical menus use the
  same design inline. Shared navigation records remain unchanged.
- Limit eligibility to visible unique targets and the existing visual
  template graph. Recheck links on save, draft, transfer, publication
  checklist and rendering. Exclude navigation from page summaries.
  A stale or missing panel preserves the normal navigation. Changing
  source or root clears the panel assignments with editor undo.
- Local candidate 6d8d6349e72aa817f88944bc11a8110e4554e990c225d185779fc137e1b2ff18.
  Connected visual-studio PostgreSQL checked a valid menu copy and
  paste, then rejected changed dependencies with indirect advanced
  code, another menu or an owner slot on paste, save and draft writes.
  Four focused builder checks and three header checks passed. Updated
  one stale source assertion to follow the existing article tagList
  variable without altering the breadcrumb contract. Architecture and
  TypeScript passed. React Doctor checked five TSX files, no omissions
  or errors, ten warnings on complexity, keys, labels and effect usage.
  Source comparison on mobocom-app:3000 differed only at tsconfig.json
  across 6460 paths.
- Authenticated Chromium on a disposable draft exercised two menu
  assignments, save, loaded preview, wide and compact panels, link
  retention and focus return. Checked both content orders on desktop
  and inline mobile at 390 px with no horizontal spill. Scoped axe checks
  found no violations in the controls, panel or mobile menu. Evidence
  in var/studio-menu-panel.json and var/studio-menu-panel-*.png. Cleaned
  the fixtures. Physical touch, other browsers and locales remain open.
- No migration or public defaults changed. Revert this commit to remove
  panel assignments from rendering. Keep exports before editing designs
  on older builds, which can discard these assignments on save.

## Live menus in the page editor — 2026-12-30

- New nav blocks follow the shared site menu. Existing saved blocks
  preserve their original links and branding until the author switches
  sources. Enable the main menu, footer, a top-level subgroup, published
  navigation pages or a section's existing mega bar. Named menu settings
  recover as a group. Editing a page cannot rewrite the menu registry.
- Shared lists support horizontal or vertical flow, three link styles,
  brand visibility and collapse by container width. Section bars retain
  their owner's availability and layout. Avoid mutating streamed links
  during hydration by handling native drag suppression on pointer down.
- Local candidate cc94d437448f8ced2c74f3fee021582e764a6eeb425172f5adf2dc40e0dacfe0.
  All 18 merge tests passed including disabled paths, missing groups,
  restoration and legacy defaults. TypeScript, architecture and the
  connected visual-studio PostgreSQL suite passed. React Doctor completed
  six affected components with zero errors and ten warnings in three
  existing files. The container differed only at tsconfig.json out of
  6459 compared paths.
- Authenticated Chromium on mobocom-app:3000 saved a disposable draft,
  selected main and footer navigation, rendered the software section bar
  and preserved the legacy block. Checked the canvas disclosure and actual
  drag source from a link. In the loaded 390 px preview Enter opened the
  menu and Escape returned focus, with 359/359 px content and available
  width. Scoped axe checks found no violations in the controls or the
  desktop and mobile navigation. No hydration mismatch on the final run.
  Evidence in var/studio-menu.json and var/studio-menu-{editor,phone}.png.
  The fixture was removed. Other sections and physical devices were not
  independently exercised. An earlier pre-load keyboard run timed out.
- No migration, automatic publish, or change to the live menu settings.
  Revert the commit to roll back. Export edited templates before saving
  with an older build, which discards the new properties.

## Media list links and layer names — 2026-12-30

- Native media lists and custom card layouts share an optional catalog,
  custom or hidden link. Configure localized text, four appearances and
  heading or footer placement. Preserve safe custom values across modes.
- Sections, columns and widgets accept searchable editor names, including
  Persian half-spaces. Public labels and anchors stay independent. Recover
  each name and the group of link settings separately in draft comparison.
- Local candidate 7a35dab3a489f8656c6a032d4c5f032013a2a11ebf657b672117e71b1614c380 on
  mobocom-app:3000 passed 27 move and merge tests, three media scenarios,
  TypeScript, architecture and connected PostgreSQL visual-studio. React
  Doctor analyzed seven TSX files without skips or errors and reported
  eleven warnings on complexity, collection lookups, labels, list keys and
  fetching in effects. Runtime comparison of 6455 paths differed only at
  the container tsconfig.json.
- Authenticated Chromium on a disposable draft exercised seven lists,
  live edits, save, layer search and saved preview. At 390 px there was
  no horizontal spill. Scoped axe checks on the name input, link controls
  and list footer reported no violations. Local evidence in
  var/studio-media-link.json and var/studio-media-link-{editor,phone}.png.
  The fixture was removed. No public defaults changed. No physical device,
  full-site accessibility or comparative benchmark claim.
- To roll back, revert these changes. No migration. Older versions ignore
  new settings and can drop them on save. Keep a design export first.

## Celebrity film roles and music credits — 2026-12-30

- In a media widget on **پروفایل چهره‌ها**, choose a music or cinema
  source and set **آثار مرتبط**. Build separate lists for acting,
  directing, producing, primary tracks, track credits and albums.
  A film or series template can match a shared actor, producer or
  director. Track and album templates can find other songs explicitly
  crediting the primary artist. The rule uses the current page identity.
- The editor filters choices using the same source and surface rules as
  the renderer. Incompatible stored rules remain editable. Missing links
  never widen the list. Celebrity previews, publishing and related lists
  use one availability check. The query requires live works and active
  people, combines the role with manual selections, and joins cast
  credits in the database. Reset the relationship to restore a general
  list. No migration or changes to existing defaults.
- Three focused relation and selection checks, visual-studio PostgreSQL,
  architecture and TypeScript passed. PostgreSQL cases cover role
  separation, cross-format credits, manual order, private albums,
  stale artists and disabled catalogs. React Doctor reviewed both edited
  components with no skips, zero errors and 18 warnings.
- Authenticated Chromium on mobocom-app:3000 used a temporary person with
  both catalogs. Confirmed the source-specific options for film and music,
  switched from director to actor, checked producer, primary track, credit
  and album lists together, saved the draft and reopened its preview.
  Scoped axe passed on the filter. Preview fit at 390 px. Test data
  was removed. No published page was changed.

## Studio profile and product review layouts — 2026-12-30

- Added destinations 70 and 71 under **طرح خانه و بخش‌ها**. Choose
  **پروفایل سازندگان** or **دیدگاه‌های محصولات سازندگان**. A default for
  either page is independent of the directory and the other layout.
  **شرط نمایش** → **یک سازنده** looks up a public developer or publisher
  by name or ID, including Persian digits. The editor keeps profile
  navigation, follow controls, approved reviews and pagination in one
  native content block. It retains that content on missing or duplicate
  placement. Metadata and numeric public routes stay with the owner.
- Studio layouts require settings management and both public catalog
  permissions (Games and Software). The review archive additionally
  requires review moderation and the Reviews module. The default picker
  also checks page management. Editing a studio record still uses the
  existing Games and Cinema admin guard. That pre-existing inconsistency
  is separate from changing presentation. Each catalog is checked
  independently for maintenance and audience limits. The guest picker
  requires at least one currently public title.
- **آثار مرتبط** supports the same publisher on game and software detail
  pages. Studio pages can show software and games developed or published
  by the current studio. Separate catalog IDs never exclude each other.
  A manager's access to private software does not broaden studio lists.
- Ten focused builder checks, TypeScript, architecture and the connected
  visual-studio and site-identity-homepages PostgreSQL checks passed.
  Coverage includes publisher-only records, stale rules, disabled sources,
  independent defaults, rights to publish or delete, and private or future
  works. React Doctor reviewed 11 TSX files across three scopes with no
  skips or errors. 21 warnings remain in the admin controls and inspector.
- Authenticated Chromium on mobocom-app:3000 saved and reloaded each
  draft rule, checked exact samples, stale choices and both destinations.
  The native content appeared once and only the approved review appeared.
  After correcting a 53 px overflow with a long name, both layouts fit
  at 390 and 1440 px. In the editor, changing the software list from
  developer to publisher updated the live preview and survived save and
  reload alongside a games list. Scoped axe passed on destination, rule
  and relation controls.
  A separate manager preview with public and restricted software from
  one publisher rendered only the public item. Temporary accounts,
  drafts, test products and comments were removed. No live defaults
  changed. Resolution after publication was verified in isolated
  PostgreSQL. Browser evidence covers drafts on the local container.
- Revert an active layout by clearing the default and unpublishing
  individual overrides. Existing content is preserved. No migration.

## Celebrity profile designs — 2026-12-30

- Use **طرح خانه و بخش‌ها** → **پروفایل چهره‌ها** for a general profile
  design, or **شرط نمایش** → **یک چهره** in Theme Builder for one person.
  The directory and existing URLs remain independent. Original contents,
  works and actions remain in their native section. Dynamic widgets can
  use the name, profile URL, biography excerpt and available profile data.
- Search, samples and exact rules use public work in open sections.
  A track inside a private album cannot qualify a profile. No directory
  sync runs on preview. Shared publication and changes to a live template
  require Settings, Cinema and Music management. Reset the design to
  restore the default, and unpublish any specific rules separately.
  No migration, automatic activation or production deployment.
- Eight focused builder cases, TypeScript, architecture and both connected
  PostgreSQL suites (visual-studio and site-identity-homepages) passed.
  These cover the public selection, stale entries, permission checks,
  exact priority and fallback. React Doctor reviewed eight TSX files with
  zero skips or errors and 15 warnings including complexity and index keys.
- On mobocom-app:3000 authenticated Chromium saved and reopened the
  draft rule, found the destination by path and showed the selected
  profile, dynamic name, songs and biography once with duplicate content
  slots. A stale selection showed an empty preview message. The first
  browser run exposed missing profile CSS in preview and a failed fetch
  on the defaults page. With the stylesheet included and the local API
  warmed, the repeat passed at 390 and 1440 px, including computed style
  checks and scoped axe on the rule and destination controls. Temporary
  data was removed. No live default was changed. Published resolution
  was checked in isolated PostgreSQL, not on a published public URL.

## Independent photo shapes — 2026-12-30

- In the picture list of a gallery, filtered gallery, carousel or
  slideshow, choose **ماسک این عکس**. Nine fixed presets work without
  a widget mask. A picture can also follow the group, opt out or use
  the group shape. A preset stays with its picture through reordering
  and filtering. When the group has a mask, its geometry and phone
  opt-out apply. A photo cannot supply arbitrary SVG paths or URLs.
- The change extends the existing mask value and preset registry.
  Choosing **طبق ترتیب نمایش** clears an override. Prior documents and
  the full-photo viewer keep their original behavior. No migration.
- Three focused mask cases passed, including all presets, the four
  widget types, damaged values, custom assets and reflections.
  TypeScript and architecture passed. React Doctor reviewed five
  files with no skips, no errors and nine warnings about complexity,
  effects, labels and index keys.
- Chromium on mobocom-app:3000 saved a temporary draft through the
  editor and reopened it against local PostgreSQL. Verified the shape
  and crop after keyboard reordering, inherited sizing, all four
  presentations, filtering, opening the full photo, slide navigation
  and phone opt-out at 390 px. Scoped axe passed on the photo controls.
  After correcting an image restriction in the local test harness,
  the browser also decoded the three gallery images. The temporary
  draft and user were removed. No public page or default was changed.

## Related media on detail templates — 2026-12-30

- Pick a live media source and use **آثار مرتبط** to show work by the
  same primary artist, tracks on this album, a shared director, the same
  cinema format, developer studio or software category. Each source
  offers its own choices. Studio and director matching uses linked IDs.
  The current entry stays out of the list. Selections and ordering still
  apply within the matches, before the display limit.
- The owner supplies the current identity only at render time. A missing
  reference, incompatible page or unavailable item yields an empty list
  with an editor notice. Existing sources default to no restriction.
  Source changes reset both filters. Use **بدون شرط ارتباط** to remove
  the relationship while keeping manual choices.
- The isolated visual-studio PostgreSQL suite passed all six rules,
  including hidden albums, membership-gated playback with visible
  metadata, missing associations, wrong owner types, draft titles,
  mixed credits, manual order and exclusions. 45 focused unit cases,
  architecture and container TypeScript passed. React Doctor reviewed
  three files with no skips, zero errors and eight warnings about
  component complexity, effects, keys and labels.
- Authenticated Chromium on mobocom-app:3000 saved a track template.
  Three samples verified two rules on one page, choice order, current
  item exclusion and a standalone track without an album. The editor
  reselected the widget after a development reload. Scoped axe passed
  on the new control. The three lists fit 390 px. Other detail owners
  have database coverage only in this batch. The temporary template
  and entries were removed. No publication or migration.

## Curate media feeds — 2026-12-30

In a live media widget, open **گزینش آثار** and select **انتخاب آثار**.
Search by title or slug. Keep the feed order, exclude choices or set a
manual order. Select up to 24 items across result pages. Each list shows
at most 16, after eligibility, exclusions and ordering. The picker uses
guest visibility. Software cards retain the native viewer rules.
Switching sources clears selections in one undoable step. A stale
selection cannot become an unfiltered feed or pick up matching numeric
IDs from another source. Choose **همهٔ آثار این فهرست** to clear the
selection. No migration or public setting change is required.

- Added scoped selection to the widget schema, renderer query identity,
  media owner and existing feed picker. Source choices are module and
  maintenance gated. A missing selection gives a preview notice.
- 44 targeted interactive and preset tests passed. The isolated
  visual-studio PostgreSQL suite passed on mobocom-app with permission
  checks, literal search, cursor paging, selected title resolution,
  restricted, future and draft items, source eligibility, unpublishing,
  ordering and exclusions before the display limit. TypeScript and
  architecture passed. React Doctor checked three files with no skips,
  no errors and nine warnings about complexity, effects, labels and keys.
- Authenticated Chromium on port 3000 verified five lists sharing a
  source and limit. The saved preview kept four distinct card sequences
  and a native track list. The private track stayed hidden. The editor
  added and removed items, reordered with the keyboard and cleared the
  filter on source change. Scoped axe found no violations in the picker.
  The preview fit 390 px. Temporary drafts and fixtures were removed.
  Browser evidence covers music and the database scenario covers cinema.
  Other media sources have scoped mock coverage. After opening the
  Tools menu for the Undo button, the browser verified recovery of
  both the source and ordered selection. The iframe reflected the
  reordered list before saving.

## Reusable media cards — 2026-12-30

In a live media widget, **شیوهٔ نمایش فهرست** offers the native layout
(default), a responsive grid, masonry and a carousel. Choose a main
and optional repeating alternate card. Three new templates bind music,
cinema and release fields. An unavailable design falls back to a safe
card and displays an editor notice. A linked card opens the entry.
Choose the native music presentation for inline playback.

- Covers match the source or use a fixed shape and crop or contain.
  Local title filtering and paging operate on up to 16 authorized results.
  No media feed now requires a library query just to render the default
  feature card. Disabled modules skip their feed query. Active card
  references are revalidated on clipboard copy and paste. Dormant card
  IDs do not prevent copying a native list.
- The connected visual-studio PostgreSQL suite passed for allowed and
  protected transfers, native fallback after a template change and
  exclusion of private and draft movies. 48 focused interactive, transfer
  and feed preset cases passed. Container type check and architecture
  passed. React Doctor reviewed seven files, no skipped checks, zero
  errors and nine warnings (complexity, labels, effects and list keys).
- Chromium on mobocom-app:3000 used temporary editorial entries for
  tracks, albums, movies, series, games and software. Native track links
  matched custom links. Hidden content stayed out. Missing template
  fallback, local paging, search, masonry sizing and carousel navigation
  passed. Eight custom lists had no horizontal overflow at 1440, 830
  and 390 px. The configured grid showed three, two and one columns.
  Image ratios and fit were measured. Scoped axe passed on grids.
  The editor saved a native-to-custom switch, poster shape and contain.
  After an editor iframe timeout, a focused rerun opened the saved
  preview and verified the ratio, artist and destination. Keeping the
  caret visible during Playwright capture eliminated a transient hydration
  warning from the screenshot itself. Temporary fixtures were removed.
  No public design was changed. Return to native presentation to revert.

## Game franchises and public playlist designs — 2026-12-30

There are now 68 destinations including 22 media listings. In the
destination picker use `/games/franchise/` or `/music/playlist/` for the
individual collection layout. Directory defaults stay independent. Keep
the native content block where the game timeline or track list belongs.
**یک مجموعهٔ بازی** and **یک پلی‌لیست عمومی** select an exact override.

The Games owner requires a currently listed game. The Music owner filters
published public editorial playlists before preview track hydration.
Member-only and personal playlists keep their own pages. Selected and
searched samples, rule validation and preview use the same public criteria.
The section permission is still required to publish or switch defaults.
Long unbroken titles now wrap inside the two collection banners.

- Isolated site-identity-homepages passed including the new collections
  cases for defaults, exact overrides, authority, draft and restricted
  rows, public visibility changes and stale rule rejection. All five
  destination and identity cases passed. Architecture passed.
- Authenticated Chromium on mobocom-app:3000 saved and reopened both
  draft rules. Scoped axe found no violations in the dialogs. Previews
  retained real owner headings, with the linked game on its timeline.
  Guest pages retained canonical links and draft isolation. A members-only
  playlist retained its VIP gate and noindex. The test playlist was empty.
  Real playback and access as a paying member were outside this check.
- Initial mobile inspection showed a clipped playlist title despite a
  correct outer width. The repeat measured the actual text rectangles
  inside both banners at 390 and 1440 px and passed. Synthetic fixtures
  removed. No published local defaults changed.
- React Doctor reviewed eight files with no skipped checks, zero errors
  and 15 warnings. Two route folders retain the original page exports.
  To roll back a design, clear its default and return overrides to draft.
  No schema change.

## Music language and dialect layouts and sample search — 2026-12-30

Search for `/music/language` in **جست‌وجوی مقصد**. The language directory
and the track lists of individual languages or dialects have independent
defaults. Choose **یک زبان یا گویش** for an exact display rule. The
registry now has 66 destinations including 20 media listings. Music owns
the taxonomy and track list. The native hierarchy, paging, metadata and
public paths are preserved.

With 40 results in the preview selector, search by name or slug in scoped
media or Forum templates. The current choice survives later filters. A
reset restores automatic selection. Every explicit preview rechecks the
current conditions, module state, maintenance and public owner visibility.

- Isolated PostgreSQL site-identity-homepages passed for independent
  defaults, exact overrides, foreign terms, exclusions, direct denial of
  unauthorized lookup, query length and a child beyond the initial 40.
- On mobocom-app:3000 authenticated Chromium checked the directory,
  a draft dialect from beyond the first 40, the live heading and URL,
  filtering without losing selection, reset, rule save and reopen and
  rule testing. Guest checks covered the native canonical and parent link
  and draft isolation. No horizontal overflow in the sample controls at
  390 and 1440 px. Scoped axe checks found no violations. An initial
  iframe timeout during a development server restart passed on retry.
  Temporary fixtures were removed. Published defaults were tested in the
  isolated database only. No local owner defaults were changed.
- Container type check and architecture passed. React Doctor checked
  nine files with no skipped checks, zero errors and 25 warnings.
- To return to the native layout, clear the affected default and return
  any active exact override to draft. No data migration.

## Nested media category archives — 2026-12-30

In **جست‌وجوی مقصد** search for `/category/`. Cinema, Music, Games and
Software now have separate category defaults. Use a second design in
**قالب‌ساز → شرط نمایش → یک دسته** for an individual category. The rule
uses the numeric term ID in that section. It does not propagate to
descendants. The picker shows the parent chain. The editor reconstructs
each sample from the permitted section tree, encoding each URL segment
once. The existing public owner supplies the listing, canonical path,
breadcrumb, filters and pagination. Disabling a default retains the design.
The registry now contains 64 destinations including 18 media listings.

- The site-identity-homepages PostgreSQL scenario passed in an isolated
  database. Four parent and child pairs exercised exact and general rules,
  exclusions, other-section rejection, manager permissions and clearing.
  Seven taxonomy tests and mocked owner checks passed. TypeScript,
  architecture and independent owner/permission review passed. React
  Doctor covered 14 files, no skipped checks, zero errors and 16 warnings
  including complexity and response handling. Among 6,432 files only
  the pre-existing local tsconfig.json differed in mobocom-app.
- On mobocom-app:3000 Chromium checked all four destinations, search
  by /category/, picker search, exact rule save and reopen, rule tester,
  nested Persian preview, rejected parent sample, guest canonical URL
  and breadcrumb, and draft isolation. Dialogs fit at 1440 px for
  Cinema/Games and 390 px for Music/Software. Scoped axe passed on the
  dialog and tester. Local receipt var/studio-media-categories.json.
  The first run logged a React warning in Next hot-reload dispatch.
  Blocking the whole hot-reload socket prevented hydration. The final
  run filtered development reload notifications only. Fixtures removed.

No live default was changed. Published routing was tested in disposable
PostgreSQL, with draft preview and native visitor routes in the browser.
No physical device or production test. No migration. Before reverting,
clear any defaults and archive new templates since older versions cannot
resolve these surface keys. Keep the saved documents for reactivation.

## Responsive style limits and batch editing — 2026-12-30

In **پیشرفته ← نقطه‌های شکست استایل** set phone and tablet limits for
a section, column or block and preview either side of each boundary.
Use **انتخاب گروهی** to apply a pair across blocks or reset to the site
ranges. Mixed selections start with the first block in document order.
Each action can be undone in one step. Links, visibility, motion and
grid limits remain independent. The tools menu closes on panel changes
and Escape returns focus to its summary.

- Three focused responsive tests and all 11 batch tests passed. The
  connected visual-studio PostgreSQL scenario retained independent
  widget and column ranges with linked motion. Architecture and
  TypeScript passed. React Doctor covered seven changed files with no
  skipped checks, zero errors and 15 warnings, including complexity in
  BreakpointEditor and outstanding editor fetch and effect warnings.
- The local mobocom-app comparison covered 6,428 files. Only the
  existing tsconfig.json differed. The first desktop accessibility
  pass found low contrast on hover. The first attempt to exit a batch
  exposed a desktop menu obscuring the controls. Both were corrected.
- A signed-in, scoped Chromium session checked localized digits, invalid
  input, boundary shortcuts, mixed and uniform selections, reset, undo,
  redo, selection changes, Escape and focus. The inspector had zero
  horizontal overflow and zero scoped axe violations at 390 and 1440 px.
  The batch panel passed scoped axe. Saving and reopening the draft kept
  the shared kit unchanged.
- Chromium, Firefox and WebKit each passed 22 CSS viewport sizes from
  390 through 1440 px for type, padding, sticky behavior, motion, tablet
  hiding, gaps and minimum height. WebKit's measured media viewport was
  10 px narrower than the window. The fixture adjusted the window and
  asserted the media width before reading computed styles. Local receipt
  var/studio-responsive-layer.json. Temporary data removed.

Earlier attempts encountered development server reloads and one memory
restart. The final session filtered explicit development reload messages
during editing. No public activation or physical device test. Three bands
remain. Reset custom widths before reverting if editing with an older
build, which ignores and can discard them on save. No migration.

## Direct manipulation of whole motion paths — 2026-12-30

In **پیشرفته → مسیر حرکت** select a section, column or widget. Choose a
double wave, three bounces or a full circle alongside the previous three
presets. Zoom to the current segment for close control points. Dragging
uses the same scale until release. Rotate a quarter turn in either
direction, reflect across either axis or reverse a complete path. The
block finishes at its original position. When reversed coordinates exceed
±120 px the button shows the proportional fit before applying it. Rounding
to pixels can lose precision. Undo restores the original coordinates.

- 15 motion tests and the connected visual-studio PostgreSQL check passed.
  A transformed path survived with linked timing, device filters and
  other effects. Architecture, TypeScript and React Doctor on MotionPath
  passed with zero reported React diagnostics. Only the existing local
  tsconfig.json differed among 6427 runtime files.
- Signed-in Chromium on mobocom-app:3000 exercised all transforms, fit,
  presets, segment zoom and dragging, undo, redo, replay, reduced motion,
  mobile opt-out, saved geometry and reopening. Handle spacing went from
  14.48 to 36.20 CSS px in the fixture. The reversed wave reached 60 px at
  half time and 59.98 px midway through its scroll range. The 390 px
  editor had no horizontal overflow in the panel. Scoped axe passed.
  No change to the shared kit. Local receipt var/studio-path-edit.json.
- Chromium and WebKit matched the referenced section at five scroll
  positions. The installed Firefox lacked native view timelines and kept
  the static fallback. Timed midpoints were 60 px in all three engines.
  Keyboard focus and reduced motion kept the control at rest. Local
  receipt var/studio-path-engines.json. Fixtures removed.

Earlier development reloads and test timing affected preview checks.
The final editor run allowed hot messages, waited for the saved draft
and replay frames, and received the update without a manual refresh.
No physical touch test or public activation. No migration. Older builds
can render saved curves. Revert the editor changes to remove these tools.

## Recover selected photos from a saved design — 2026-12-30

In draft recovery expand **انتخاب فیلدهای جداگانه**. In galleries,
filterable galleries, carousels and slides choose a changed photo by its
current position and name. Its entire saved row replaces the local row
in place, including captions, links, focus and mask overrides. Matches
require the exact same non-empty source once on each side. Reordered
photos retain their local positions. Missing, ambiguous and changed
sources require the full Items option. Selecting Items clears individual
choices for the same widget. The domain also rejects overlaps, forged
choices and changes that would be silently normalized.

- All 16 draft merge tests passed, covering all four photo widgets,
  duplicates, reordering, stale choices and invalid lists. TypeScript and
  architecture passed. React Doctor checked DraftRecovery with zero errors
  and two warnings on complexity and lookups. Only the pre-existing
  tsconfig.json differed among 6427 runtime files.
- Two authenticated users on mobocom-app:3000 created a real PostgreSQL
  revision conflict in a temporary template. Chromium verified that a
  different user could not read the private draft. Duplicate photos
  were excluded. Checked keyboard selection, whole list exclusion and
  the exact saved and private documents after applying a single photo.
  Scoped axe and overflow checks passed at 1440 and 390 px.
  Undo restored the exact original draft and redo restored the merge.
  The selected photo stayed checked through both viewport changes on
  the final run. Local receipt var/studio-photo-recovery.json from
  var/studio-photo-stable.cjs. Temporary fixtures were removed.

Earlier runs hit development memory restarts, an interrupted login and
reloads during recovery. One early interaction lost its selection while
the editor was loading. The passing run waited for initial loading and
isolated hot updates after hydration. No change to server configuration.
Physical devices, other engines and non-photo row recovery remain open.
No migration. Reverting this change restores whole-list recovery and
leaves existing saved documents readable.

## Responsive masks and framing for photo collections — 2026-12-30

Open **استایل → ماسک** on a hero, gallery, filterable gallery, carousel or
slides. A sequence supports first, odd and even positions and alternating
horizontal or vertical reflections for built-in masks. Reflection affects
the shape only. Counting follows the current filtered results. Each item
can follow or override the mask pattern and choose one of nine crop anchors.
The group phone opt-out takes precedence. CSS mask variables are shared
per group. Viewer photos, captions, hit areas and controls remain intact.
No new permission, dependency, activation or schema change.

- Two targeted mask tests passed, including malformed input, mobile,
  per-item overrides and reflection. The connected visual-studio PostgreSQL
  check verified saved pattern, geometry and photo settings. TypeScript and
  architecture passed. React Doctor reviewed six components with zero errors
  and eight warnings including label structure, index keys, complexity and
  effect-based fetching. Only the existing runtime tsconfig.json differed
  among 6426 files.
- Authenticated Chromium on mobocom-app:3000 checked all five blocks in a
  private template. Saved framing and per-photo overrides survived reopening
  preview. Confirmed the published revision stayed unchanged, 22 unmasked
  controls and labels, narrow preview opt-out and vertical reflection,
  gallery filtering, slide navigation by pointer and keyboard, opening a
  full-size photo, previous photo, Escape and focus return. Scoped axe on
  the mask inspector passed. Local receipt var/studio-artwork-browser.json.
  A prior attempt encountered a development server memory restart and
  a stale test selector. The final run passed and test fixtures were removed.

No public activation on the shared site, physical phone or cross-engine
proof. Shapes are shared within a group. Reset the crop anchor to centre
and remove the mask to restore native rendering. Export designs before
reverting to an editor without sequence settings.

## Individual Forum category and tag overrides — 2026-12-30

Open **قالب‌ساز → شرط نمایش** for a separate category or tag template.
Change the general rule to **یک دسته** or **یک برچسب** and choose a public
match by name. The rule tester accepts the same selection. Explicit
matches take precedence over the general design. Exclusions keep their
existing precedence. The public route supplies the stable ID after
checking public visibility. Forum access checks and personal feeds remain
with the original owner. Other browse surfaces still reject item rules.

The picker searches up to 40 results at a time, independently of the
preview sample window. Manager cards resolve up to 200 referenced IDs per
scope to public names and fall back to IDs. Template search includes those
names. Public choices are rechecked on rule changes and activation.

- Both focused destination tests and the connected site-identity-homepages
  PostgreSQL check passed. Covered forbidden publication, general and
  item-specific selection with lower numeric priority, clearing the
  general template, restoring it and disabling the override, excluded
  previews, invalid and stale public targets, and public label removal.
- Authenticated Chromium on mobocom-app:3000 checked private drafts against
  15 categories and eight tags. Search, empty results, selection retention,
  saving and reopening, label chips, template lookup, rule tester selection
  and reset, matched and mismatched previews passed. No overflow in the
  rules dialog at 1440 for categories or 390 for tags. Scoped axe passed
  on the dialog and probe picker. Temporary fixtures were removed.
  Local receipt var/studio-forum-exact-browser.json.
- TypeScript and architecture passed. React Doctor completed six files with
  zero errors and 13 warnings including complexity and dialog handling.
  Only the existing tsconfig.json differed among 6425 checked runtime files.

No live activation on the shared site, physical devices or other browsers
tested. No migration. Unpublish the override to use the general design.
Export scoped templates before reverting the code. Older versions cannot
read item-specific rules on listing templates.

## Separate Forum category and tag designs — 2026-12-30

**طرح صفحهٔ اول** now offers 60 permission-filtered destinations in total.
Search for `/forum/c/` and `/forum/tag/` to set different defaults for
category and tag pages. The category directory and global topic lists keep
their own defaults. The selected sample updates the preview and page link.
Dynamic title and URL use the actual Forum scope. The Forum owner still
resolves access, topics, subforums and controls before applying a template.
Personal filters keep the native view.

- Two focused destination tests passed. The connected site-identity-homepages
  PostgreSQL check covered both defaults, denial without forum.moderate,
  cross-scope mismatch, fallback and clearing without losing stored designs.
  It excluded VIP-only and unlisted samples and rejected stale selections
  after the category became private. TypeScript and architecture passed.
  React Doctor reviewed five components with zero errors and 15 warnings
  including component complexity and effect handling. Only the existing
  runtime tsconfig.json differed among 6424 files checked.
- Authenticated Chromium on mobocom-app:3000 found 15 public categories and
  eight public tags. Two private drafts rendered with native titles and
  filter links at 1440 and 390 px respectively without horizontal overflow.
  Invalid samples kept an editable canvas. Public-route requests retained
  the native design. Changing and resetting the tag sample updated both
  the embedded preview and path. The private link carried the sample.
  Destination and sample controls passed scoped axe checks. Fixtures removed.
  Local receipt var/studio-forum-scoped-browser.json.
- One earlier run logged a React mount warning during development reloads.
  With routes warmed and hot reload isolated, the final run had no runtime
  errors or repeated warning. Root cause unconfirmed. Images were blocked
  by the fixture. No physical device test or public activation in the shared
  local site. The sample list is limited to 40 per scope. Individual overrides
  remain open. No schema change. Clear either default to restore native layout
  and export templates before reverting to an editor without these surfaces.

## Responsive masks for layers and images — 2026-12-30

Choose **ماسک** on a background layer, image or dynamic cover. Nine presets,
local transparent PNG and WebP files and bundled SVG images use a shared
layout. Adjust fit, width, position, repeat, inverse visibility and preset
reflections. Phones can inherit, adjust the geometry or omit the mask.
The [Elementor mask reference](https://elementor.com/help/mask-option/)
also describes other widget types. Arbitrary uploads of SVG markup and
remote masks are outside this implementation. A missing file can hide the
masked image. Check local paths after transferring a design.

- Three focused tests passed for document handling, invalid input, damaged
  mask isolation, layer order and recovery. The visual-studio PostgreSQL
  check passed with a persisted mask, export, import and blocked transfer URL.
  TypeScript and architecture passed. React Doctor reviewed seven files with
  zero errors and nine warnings in four files, including complexity and labels.
  Of 6424 files checked, only the local tsconfig.json differed.
- Signed-in Chromium on mobocom-app:3000 checked keyboard selection, a flipped
  inverse brush, vertical repetition and 65% desktop versus 5% phone width.
  The heading and wave were unaffected. A disallowed path kept the old mask.
  A local WebP masked a linked image, leaving link and caption unmasked.
  Phone opt-out, draft persistence, removal and undo passed without changing
  the saved revision. The mask panel had no scoped axe violations or horizontal
  overflow at 390 and 1440 px. The temporary fixture was removed. Local
  receipt var/studio-mask-browser.json. The first assertion was corrected to
  account for Chromium reporting composition for each mask layer.

Dynamic covers, other browsers and physical devices still need visual checks.
No migration or automatic publication. Remove the mask or restore a revision.
Export designs before reverting the code or editing in an older version.

## Editable section background slideshows — 2026-12-30

In the existing layer inspector choose **اسلایدشو**. Add up to twelve
photos, choose a focal point per photo, reorder or remove them, then
configure fit, timing and motion. The first nonempty photo remains the
poster. Choose a finite or repeating sequence, optional shuffle, fade,
directional slide or cut, and slow zoom in or out. The preview and visitor
renderer share keyboard-operable navigation. Manual changes pause the timer.
The low-data setting and reduced motion keep the initial presentation still.

- Four background and recovery tests, the connected visual-studio PostgreSQL
  check including design file inspection, architecture and TypeScript passed.
  React Doctor completed five files with zero errors and two complexity
  warnings. Of 6421 files, only the existing runtime tsconfig.json differed.
- Signed-in Chromium on mobocom-app:3000 used a temporary template with
  three local photos. Checked order and position in the personal draft,
  upward transition, contain, zoom, keyboard pause and reverse, editor and
  system motion reduction, finite playback and restart. Deleting the first
  photo promoted the second. Undo restored the ordered list. The low-data
  preview requested only the first image. Both panel widths (390 and 1440)
  passed scoped axe and overflow checks, and the navigation passed axe.
  Fixture removed. Local receipt var/studio-slideshow-browser.json.

Earlier runs recovered from a development reload and corrected the
expected first photo after deletion. Other engines, hardware, remote media
and every transition combination remain unverified. No automatic
publication or migration. Remove the layer or restore a revision to undo.
Export first before reverting the code or using an older editor.

## Background video, clip range and contrast — 2026-12-30

In the section inspector add a video layer and choose a direct MP4 or
WebM and a still image from the media library. Set the crop, time range,
playback and phone preferences. Light and dark text actions add an
editable colour layer and set the section tone in one history entry.
Explicit widget colours still take precedence. One of four layers can be
a video. The URL travels in design files, so use public assets only.

The site domain validates the optional fields. Rendering rechecks URLs
and keeps the silent video source detached until eligible for playback.
The existing low-data context, reduced motion settings and preview motion
switch suppress automatic loading. The visitor can start, pause, cancel
a pending load and retry a failed one. The control has its own space.
The preview permits only this additional button and retains the form guard.

- Three focused domain and merge checks, TypeScript, architecture and the
  PostgreSQL visual-studio scenario passed, including file transfer and
  rejection of unsafe media references. React Doctor completed seven files
  with zero errors and nine warnings including complexity in the media
  editor and playback controls. Of 6419 tracked files the runtime differed
  only in its existing tsconfig.json.
- Signed-in Chromium on mobocom-app:3000 decoded the local orbit WebM.
  Verified zero media requests in reduced motion and low-data mode,
  keyboard pause and resume, editor motion, hidden and still-only phone
  layouts, return to the still after one play, repeat from 2 to 4 seconds,
  overlay colour, Undo and Redo, offscreen pause and resume. Intercepted a
  delayed and a failed download separately to check cancellation, still
  retention and retry. Scoped axe and overflow passed at 390 and 1440 px.
  The page revision stayed unchanged. Removed test users and drafts.
  Local receipts var/studio-video-browser.json and var/studio-video-live.log.
- Independent review caught pending-load feedback and stale intersection
  observations. The final run includes both fixes and the earlier correction
  to reset preview playback when the play mode changes.

No migration or automatic publication. Remove the layer or restore a
revision to undo. Export designs before reverting code. Only local WebM
was played. External providers, MP4 decoding, other engines, physical
devices and frame-accurate timing remain unverified.

## Repeatable picture layers — 2026-12-30

In a section's image layer choose **تکرار تصویر** for a texture, one row
or one column. Width is 8–1024 CSS pixels and the image keeps its ratio.
The phone follows the shared width unless overridden. Each pattern keeps
the existing layer's phone art, position, visibility, opacity and blending.
Old documents keep cover and contain. The existing URL guard runs before
building any picture or pattern, and the repeat values use a closed list.

- Background layer bounds and invalid modes passed. The connected
  visual-studio PostgreSQL check round-tripped a tiled layer with an
  independent phone width through the design file. TypeScript and
  architecture passed. React Doctor completed seven files with zero
  errors and nine warnings in existing components.
- Chromium checked a saved private draft on mobocom-app:3000. It rendered
  different phone and desktop photos, a 161 px row and an 8 px mobile
  override, restored width inheritance, switched to contain and undid
  the switch. No overflow or scoped axe violations in the panel at 390
  and 1440 px. Temporary fixtures removed. The first attempt lost the
  editor when the Next development worker restarted at its memory
  threshold. Chromium returned an explicit auto height for background-size.
  The width assertion accepts both equivalent serializations. All four
  layer actions fit on one line each after scoping their padding. Local receipt
  var/studio-pattern-browser.json.

To undo, choose Cover or Contain, or restore the preceding revision.
Export before reverting the code. Older editors omit pattern settings
on save. No migration, production publication or physical device run.

## Responsive section backgrounds and divider widths — 2026-12-30

Use the section inspector to layer up to four colours, gradients or photos
over an existing fill. Each layer has a device range, one of eleven blend
modes and normal and hover opacity. Pick a point on a photo or use the
sliders. Phones can use a separate photo and position. Each divider has
independent desktop and phone widths from 100% to 300%.

The site document owns these optional fields. Draft, template and page
submissions reject malformed stacks. Reading a malformed stored decoration
keeps the section and omits the stack. Recovery preserves layer order and
ignores differences in JSON object key order. The renderer keeps blends
inside the section and decorations behind the controls and content.

- Four focused background and divider tests and the 15-test merge suite
  passed, with overlap. The connected visual-studio PostgreSQL check
  covered invalid saves, draft versions and design file transfer, including
  rejection of an unsafe image URL. TypeScript and architecture passed.
- React Doctor completed seven files with no errors and nine warnings in
  the existing inspector, draft comparison and renderer. The picture's
  accessibility attribute belongs on its image. The first CSS pass also
  exposed a selector collision with the layer tree, now scoped separately.
- Signed-in Chromium on mobocom-app:3000 used a temporary unpublished
  template. Checked rejected input, three swatches, four-layer cap, copy,
  move, delete, Undo, click and keyboard positioning, hover, saved draft
  and unchanged page revision. The browser loaded different local files
  at desktop and phone widths. The divider scaled to 300% and 101%
  without horizontal overflow. Scoped axe checks at 1440 and 390 px
  passed. Preview decorations also passed scoped axe. Fixtures removed. Local receipt var/studio-background-browser.json.

No migration or automatic publication. To roll back, export affected
designs before reverting this slice. Older editors discard unfamiliar
fields on save. Reload old editor tabs before editing. Physical devices,
other engines, video and image tiling remain open.

## Unobstructed inspector and independent divider recovery — 2026-12-30

The existing assistant button moves to the fullscreen editor toolbar so it
cannot cover the inspector. Normal Admin pages keep the shell launcher.
The same guard, modal and focus target remain in use. During draft recovery
select the saved top or bottom divider independently. Removing a saved edge
does not discard the other edge, local background, layout or content.

- Signed-in Chromium on mobocom-app:3000 verified a single 44 px button
  clear of the inspector, keyboard open, Escape and focus return, the normal
  launcher outside the builder and no AI writes. An icon sizing correction
  was verified at 20 px. Two separate page editors then recovered only the
  saved top divider on an actual conflicting private draft. The saved version
  and local bottom edge, other content and background stayed intact. Private
  writes, Undo and Redo were read back from PostgreSQL. Both scoped axe
  checks and width checks passed at 390 and 1440 px. Fixtures removed.
  Local receipts var/studio-launcher-browser.json and
  var/studio-edge-recovery-browser.json. A dev-server reload interrupted the
  first two-user run before controls loaded. The complete retry passed.
- Fourteen focused merge tests, TypeScript and architecture passed. React
  Doctor reviewed four files with zero errors and sixteen warnings in
  recovery, editor and assistant for complexity, state and fetch patterns.
  Parity covered 6,413 files except runtime tsconfig. No migration, privilege
  or provider change. Revert UI placement and recovery choices to roll back.
  The capability matrix includes the remaining overlay and sizing scenarios.

## Independent section shape dividers — 2026-12-30

Six built-in shapes for either edge with desktop and phone heights, mirroring,
alpha and kit colours. Choose a shape, copy it to the other edge, adjust or
remove it independently and undo. No arbitrary SVG markup. Shapes ignore
pointer events, remain hidden from assistive technology and do not allocate
layout space. Existing sections render without decorative nodes.

- The focused divider test checked all presets, invalid data, cloning and
  independent edges. Connected visual-studio PostgreSQL verified persistence,
  export and inspection. React Doctor covered five files, zero errors and
  nine warnings on labels, keys, fetching and complexity. Architecture passed.
- Signed-in Chromium on mobocom-app:3000 exercised shape choice, keyboard
  sizing, alpha, flip, copy, independent edits, removal and undo. Both
  desktop edges measured 65 px and the phone measured 31 and 0. No change
  to desktop section height. No scoped axe findings or overflow at 390 and
  1440 px. Personal draft readback matched, saved revision unchanged and
  fixture removed. Local var/studio-edges-browser.json. Screenshot inspection
  found the existing AI launcher overlaps the lower inspector on desktop.
- The first type check found the new optional field on WidgetStyle. Moved
  it to BuilderSectionStyle with no runtime change. Container TypeScript then
  passed and parity covered 6,413 files except runtime tsconfig. No migration.
  Remove the two shapes to revert. Older editors can drop these settings.

## Multi-stop background gradients — 2026-12-30

Advanced style supports linear, radial and conic fills with two to six
colours. Add, reverse, position, remove and reset intermediate stops, adjust
the centre and angle, enter alpha hex or keep kit references. Existing
two-colour output is unchanged. A section with a conflicting base colour
or image offers explicit clearing with undo. Shared fills propagate together.

- Four focused builder tests covered bounds, palette output, linked styles
  and returning to the inherited fill. Connected visual-studio PostgreSQL
  persisted a conic fill with kit and alpha. Container TypeScript and
  architecture passed. Runtime parity matched 6,409 tracked files except
  runtime tsconfig. Domain review covered linked overrides and validation.
- Authenticated Chromium on localhost:3000 verified the section conflict
  action, legacy linear output, focus and keyboard positions, six-colour
  limit, mirroring, removal, reset, invalid colour cancellation, alpha
  preservation, correct personal draft and unchanged saved version. Computed
  radial and conic images matched the swatch. No scoped axe violations or
  overflow at 390 and 1440 px. Local var/studio-gradient-browser.json and
  screenshots. Temporary account and draft removed.
- React Doctor covered all three changed components, zero errors and ten
  warnings on complexity, keys, labels and fetching. No other browser
  engine tested for the new controls. No migration. Revert client and
  validator together. Older software falls back to endpoint colours and
  can discard new settings on save. Back up designs before downgrading.

## Portable design files in the Blocks panel — 2026-12-29

Download all sections, a selected section, column, group or widget. Review
a 600,000-byte versioned JSON file and choose insert or append. The existing
read-only editor route checks origin, bounded request, current permission and
exact export revision. The server resolves shared styles and rejects files
that change under validation or sanitization. No local forms, feeds, code,
protected slots or linked designs. No auto-publication. Duplicate anchors
block insertion. Media URLs remain addresses. Files may contain private
content. The destination kit supplies palette slots.

- Five focused transfer tests, connected visual-studio PostgreSQL including
  cross-destination read-only inspection, personal drafts, stale revisions,
  unauthorized access, forged HTML, iframe and request limits, container
  TypeScript and architecture passed. Independent review identified streaming
  limits, embedded frames and anchor collisions, addressed before acceptance.
- Authenticated Chromium on mobocom-app:3000 with page permission verified
  all-sections, group and single widget downloads, malformed and oversized
  files, review before insertion, group append and undo, insert at selection,
  unique IDs, personal draft persistence and unchanged saved version.
  At 1440 and 390 px the review controls had no overflow or scoped axe findings.
  Local receipt var/studio-portable-browser.json. Temporary account and draft
  removed. The test used one installation. Cross-host media migration and
  a second independent installation are unverified.
- React Doctor examined both changed components. Zero errors, five warnings
  including complexity, async state and URL cleanup. The download URL is
  revoked in a delayed finally callback. Runtime parity covered 6,406 tracked
  files except runtime tsconfig. Revert the file UI and transfer handler
  together to roll back. Inserted designs use ordinary builder sections.

## Selective brand appearance files and concurrent edits — 2026-12-29

In the global kit, download the current appearance, compare a versioned JSON
file (16 KiB maximum) and select individual colors, typography and control
styles for the preview. Saving is explicit. Shared style and query definitions
stay local. The private PUT checks the loaded appearance inside the serializable
write and returns 409 on a missing or stale baseline. Reload older tabs before
saving. On conflict export unsaved changes before reloading the latest kit.

- Two kit transfer tests, connected visual-studio PostgreSQL (including real
  competing 200/409 updates, origin, permission, audit rollback and preserved
  definitions), architecture and container TypeScript passed.
- React Doctor examined two components with zero errors and six warnings in
  kit-panel. Container parity covered 6,402 files except runtime tsconfig.
- Authenticated Chromium at localhost:3000, 390 and 1440 px, exercised a real
  download, file chooser, invalid file, selective preview without writes,
  keyboard focus return and reload. Scoped axe found no violations. The
  browser simulated 409 to avoid changing local branding. PostgreSQL exercised
  the real handler. Receipts in var/studio-kit-browser.json and screenshots
  are local. The test draft was removed. No cross-browser claim.

Rollback by restoring an exported appearance or reverting client and handler
together. No schema changes. No whole-site asset or query migration.

## Mobile photo collections and nested navigation — 2026-12-29

Filterable galleries now support column counts at gallery widths up to
620 and 310 px and a fixed gap or the existing automatic spacing. Filter the
collection directly in live preview. Enable thumbnails in the photo viewer,
swipe within a category, zoom and scroll or navigate with the keyboard.
The photo viewer only mounts images on opening and returns focus to the tile
on close. Deck gestures ignore the viewer, including when swipe is off.

- Three focused gallery and slide tests, connected PostgreSQL visual-studio,
  TypeScript and architecture passed. React Doctor covered seven files with
  zero errors and ten warnings including viewer complexity, labels and keys.
- Authenticated Chromium on mobocom-app port 3000 verified live filtering,
  navigation, private spacing edits, focus restoration, thumbnail selection,
  RTL and LTR touch emulation, keyboard, vertical movement, zoom and opt-out.
  At widths 980, 560 and 290 the custom gallery used 4/3/2 columns and
  unchanged defaults used 4/2/1. Mobile dialog had no overflow or scoped
  axe findings. Nested galleries with swipe on and off kept their outer
  slide still, including during zoom. Swiping the outer slide advanced it.
  Local receipts in var/studio-gallery-{browser,nested}.json. No physical
  touch device test. Test fixtures removed. Runtime parity covered 6397
  tracked files with the expected tsconfig exception.
- No migration or new permissions. Turn off swipe and thumbnails or revert
  the change to restore the earlier viewer. Original grid defaults remain.

## Inspect rendered designs at the current viewport — 2026-12-29

Choose Review design in live preview. Check block DOM counts, images,
viewport overflow, image failures and missing alternatives, empty headings,
multiple main headings and skipped levels. Jump to the inspector from a
finding or one of the five largest blocks. The browser stores optional
per-page advisory thresholds only when requested. Defaults of 1000 elements
and 20 images are starting values. The later frame performance extension
adds 3000 ms and 2048 KiB. No page writes or publication gates.
The checks do not give a complete accessibility audit.

The scanner checks the same-origin frame, page, sample, stored revision,
private version and editable IDs. It rejects mismatched snapshots while the
preview refreshes. The authenticated preview carries the revision it rendered.
No schema or permission changes. Revert these files to remove the feature.

- TypeScript, architecture and connected PostgreSQL visual-studio passed,
  including separate saved and private markers. React Doctor completed for
  three files with zero errors and 11 warnings in the editor.
- Signed-in Chromium on mobocom-app port 3000 reported the seeded heading
  problems and failed image. Verified limit validation, localized digits,
  persistence, reset, rejection of a stale marker, rescan and keyboard jump
  with no iframe reload or design writes. At 390 and 1440 px the dialog had
  zero horizontal overflow and no scoped axe findings. No page errors.
  Local evidence in var/studio-review-browser.json and var/studio-review-{390,1440}.png.

## Recover nested groups and product data bindings — 2026-12-29

When two authors edit a design, compare versions and open individual fields.
Select a nested container by column, position and name. Recover its layout,
grid placement and span, name, tone, padding or corner radius independently.
The selection is scoped to the same section, column, group and parent.
Children and order stay local. Each product binding now carries or clears
its specification key together with its source, even on a key-only change.
A dynamic value also offers separate label, fallback and text element choices.

- All 13 builder-merge tests passed including identical group IDs across
  columns, stale choices, invalid data and atomic specification recovery.
  TypeScript, architecture and connected PostgreSQL visual-studio passed.
  React Doctor completed with zero errors and two warnings on the existing
  DraftComparison complexity and a lookup.
- Two signed-in test editors on mobocom-app port 3000 verified saved-only
  preview, keyboard selection, clear, selective private recovery, undo, redo,
  another author's intervening change (409) and explicit save after review.
  Chromium at 390 and 1440 px found no horizontal overflow, scoped axe
  findings or page errors. See var/studio-nested-browser.json locally.
  Temporary records removed and verified. Source parity covered 6392 files
  with the expected runtime tsconfig exception.
- No migrations, new permissions or publication. Revert this change to remove
  the choices. Group moves, individual collection rows and three-way merge
  remain outside this change.

## Exact preview widths and per-layer motion limits — 2026-12-29

In the live builder, set a width between 240 and 2560 CSS pixels using the
slider or keyboard. Compare the current draft with the saved version at that
width or switch to a device preset. Width and zoom are local to the editor.
Under motion timing, set inclusive mobile and tablet viewport limits on a
section, column or widget. Reset restores 767 and 1024. These limits only
affect motion on the selected layer. Grid container settings stay separate.
No migration or new permission. To roll back, reset the optional limits or
revert this change. Older renderers use their default thresholds.

- Passed 14 motion tests, two focused grid tests, connected PostgreSQL
  visual-studio including timing persistence, TypeScript and architecture.
  React Doctor reported zero errors and 15 warnings, including complexity,
  effect usage and the existing same-origin preview iframe.
- On mobocom-app port 3000 the saved preview used the public renderer.
  Chromium, Firefox and WebKit each passed 13 CSS widths including both
  sides of the custom and standard boundaries, pointer effects and a
  reduced motion check. WebKit's scrollbar required measuring media width.
  Physical touch devices and full cross-engine path coverage remain open.
- Signed-in Chromium verified width entry, presets, zoom without iframe reload,
  validation, reset, undo and redo, live CSS, comparison at 561, 1440 and
  561 pixels, no overflow, no scoped axe findings or page errors.
  Local evidence in var/studio-widths-{chromium,firefox,webkit,live}.json.
  Source parity covered 6392 files with the expected runtime tsconfig exception.
- Correction to earlier local cleanup reports. The old fixture filter skipped
  page templates. Matched and removed 22 test-only drafts, 56 revisions and
  29 scoped settings by fixture IDs and authors. No matching leftovers on
  recheck. The current harness also cleans up page templates.

## Product specifications and article taxonomy in templates — 2026-12-29

Choose Brand, Category or Product specification on Shop details. Choose
an attribute key from the current preview or enter a known key. Use it
in a text binding, standalone value, hotspot or Filled and Empty rules.
The product owner projects only populated public fields from the active
category group. Variants, unknown keys and arbitrary paths are excluded.
The preview passes bounded keys and labels to the editor through the
existing frame and origin checks. No new data queries or publication
actions. Articles reuse the displayed category, tags and reading time.
Replace the new bindings and remove their rules before reverting the
patch. No migrations or changes to protected defaults.

Five focused checks and connected PostgreSQL visual-studio passed,
including storing a specification key on a hotspot. TypeScript,
architecture, whitespace and local source parity passed with the known
tsconfig difference. React Doctor completed ten files with zero errors
and 29 warnings including complexity, keys, labels, effects and anchors.

Chromium on mobocom-app at localhost:3000 verified article metadata,
Shop category and brand, the sixth product specification against the
public specifications tab, affixes and both display outcomes. Another
product used fallback text. Next restarted at its development memory
threshold during the editor check. A scoped retry verified six suggested
keys, the three selectors, an invalid path, a private draft and the live
fallback. No page errors or scoped axe violations on the key input.
Temporary users and designs removed. No live products or articles edited.
Other engines, physical devices and English rendering remain unverified.

## Show layers when a public entry field is filled or empty — 2026-12-29

In Display conditions choose a field, then Filled or Empty. Supports
sections, columns and blocks. Real detail entries supply the same public
fields before fallback. Missing previews and archive headings match
neither case. The check runs before collecting feed requests and passes
through linked designs and custom page descriptions. Native slots stay
available. Card templates with these conditions cannot inherit a host
entry by accident. The selector accepts only registry keys and two tests.
No new reads, authorization logic, audience targeting or migrations.
Remove the condition or restore the prior revision before rollback,
since older renderers ignore this rule.

Four targeted tests passed for layered conditions, metadata, slots,
nested content and loop eligibility. PostgreSQL visual-studio verified
round-trip storage. TypeScript, architecture, whitespace and source parity
passed with the retained local tsconfig difference. React Doctor completed
six components with zero errors and 12 warnings around complexity, async
patterns and anchors. Chromium on mobocom-app at localhost:3000 checked
two album samples, all three levels, the owner slot exactly once and
private draft isolation. The first run lost its preview during dev reload.
After waiting for the frame to settle, switching Filled to Empty hid the
artist heading, selecting an absent director brought it back, and clearing
the rule persisted. Superseded preview requests were cancelled during
refresh. No page errors or scoped axe violations on the final run.
Temporary account and template removed. Other detail routes, browser
engines and physical devices were not exercised in this check.

## Dynamic media text on detail templates — 2026-12-29

Choose a public media field in a text binding or the dynamic value
widget. The grouped selectors include 15 fields from film, series, track,
album, game and software details. The owners supply already available
display strings. No extra queries, arbitrary record paths, new image or
link sources, loop fields, migrations or changes to published defaults.
See the [capability matrix](../../specs/visual-site-studio/PRO_CAPABILITY_MATRIX.md)
for availability. For rollback, replace these bindings with ordinary
text or restore the previous template revision before reverting the patch.

Four binding and loop checks passed, along with connected PostgreSQL
visual-studio, TypeScript, architecture and whitespace checks. React Doctor
reviewed eight files with zero errors and 17 warnings including complexity,
keys, labels and existing async patterns. Chromium at localhost:3000 on
mobocom-app checked saved previews for two public entries in each of six
surfaces, heading affixes, fallback and sample switching. Across those
samples, 14 keys showed real values. Producer had only fallback and some
optional values were absent for individual types. The album editor checked
both grouped selectors, private draft isolation and a live field change
after the development preview settled. Scoped axe found no violations on
either picker. Temporary templates and account removed. No cross-engine
or published route proof in this run.

## Link scroll effects across sections — 2026-12-29

In Advanced → Motion timing, choose another section by number, heading
or anchor. The editor stores the stable ID. For a selection of blocks,
use Entrance sequence → On scroll to keep individual sources, reset to
the layer or its parent, or use a single section for the whole sequence.
The chosen source drives the other scroll effects of those layers too.
A source much further down the page can delay an entrance.

The renderer scopes named CSS view timelines to each design and derives
the clocks from visible sections. Missing or device-hidden sources fall
back to the layer. The same fallback works where a view timeline is
available without timeline scope. Load and loop tracks keep their own
timing. No new scroll listeners. Template copies remap internal references,
partial transfers drop external references, and the style clipboard
cannot import another document's source. Reverting this patch returns
to layer timing for linked effects. No migrations or default changes.

22 motion and bulk tests, connected PostgreSQL visual-studio, TypeScript,
architecture and whitespace checks passed. React Doctor reviewed five
files with zero errors and ten warnings around complexity, inspector
labels, keys and an effect. Chromium on mobocom-app at localhost:3000
verified source selection, undo/redo, missing-link recovery, a saved
three-layer sequence and actual section, column and block timelines.
The two measured animations shared the same subject and reached 31.32%
and 66.96% together. Hidden sources at 820 and 390 px used local timelines.
Reduced motion suppressed animation. Scoped axe found no violations in
timing or bulk controls. The temporary account and template were removed.
Other browser engines and physical touch devices remain unverified.

## Grid breakpoints by container or viewport — 2026-12-29

Columns and nested groups now have optional grid breakpoints. Editors
can choose whether to measure each grid's own width or the viewport,
enter mobile and tablet limits in Persian, Arabic or Latin digits, and
apply both together or reset. Existing layouts retain their markup and
767/1024 px viewport behavior. The document normalizer accepts bounded,
ordered integers on grids only. Default settings require no extra data.

Opted-in layouts use CSS container or media queries. No per-grid resize
listener is needed. Each range switches the track proportions, cell
spans and pinned positions together. The outer element retains editor
identity, column weight and surface styling. Resizing a range previews
only on a matching grid, with independent placement and track controls
from the frame width. Browsers without container queries fall back to
viewport limits.

Ten focused grid tests, connected PostgreSQL visual-studio, TypeScript
and architecture checks passed. React Doctor reviewed nine files with
zero errors and 18 warnings in editor.tsx and inspector.tsx, including
complexity, effect use and label structure.

Chromium on mobocom-app at localhost:3000 verified invalid input,
reset, Persian digits, field alignment, live drag and Escape cancellation,
persistence, reopening and layout at 1440, 980,
850, 521, 520 and 390 px. In one 1440 px frame a 355 px column used
mobile settings and an 829 px column used tablet settings. A 1216 px
desktop grid contained a 1192 px tablet grid with a separate threshold.
The checks covered track ratios, pinned positions, the unchanged legacy
grid, no horizontal grid overflow and zero scoped axe violations in
breakpoint controls. Other browser engines and physical devices remain
untested. The temporary template and account were removed.

Reset a grid to its viewport defaults to opt out. An older renderer
uses the original device ranges and an older editor may discard custom
limits on the next save. No database migration or public default change.

## Compare earlier layouts and recover individual settings — 2026-12-29

The editor can compare the current saved design with an earlier dated
layout even when there is no private draft. Selecting history requests
the existing permission-scoped version list. Choosing a version renders
two private frames with the same sample. Both check the saved digest,
page ID and archived revision. No historical layout is restored by this
action. Current linked styles, templates and dynamic content still apply.
Layouts with advanced code are unavailable as a historical comparison.

After an edit conflict, choose saved section background, spacing and
alignment, width, stacking, visibility, advanced styling, display rules
or anchor. For a matching column, choose its relative width, layout,
advanced styling or display rules. Stable IDs preserve local order,
children and unrelated edits. Whole-section replacement clears its
individual choices. Changes go into the private draft and still require
an explicit save. Duplicate anchors and invalid selections are rejected.

The nine focused merge tests, connected PostgreSQL visual-studio and
builder-history, TypeScript and architecture checks passed. React Doctor
reviewed five files with zero errors and 16 warnings, including frame
sandboxing, editor effects and component complexity.

On mobocom-app at localhost:3000 Chromium compared two earlier layouts
and a draft, verified the titles, keyboard and pointer controls, restored
focus, rejected stale and anonymous requests, retried list and frame
errors and synchronized scrolling at 1440, 820 and 390 pixels. Scoped
axe found no issues in dialog controls. Embedded content, native devices
and other browser engines remain outside this evidence.

Two signed-in editors verified private recovery, combinations of saved
settings and individual text, whole-section exclusivity, undo, redo, a
second 409 conflict and an explicit save. At 1440 and 390 pixels the
recovery panel showed no overflow and scoped axe reported no violations.
Both temporary templates and test accounts were removed. Revert the
patch to return to draft-only comparison and previous recovery options.
No migration, published design or live default was changed.

## Compare a saved design with a private draft — 2026-12-29

Open comparison after a local edit has synced. Drag the divider or use
the keyboard slider, scroll both views together and switch between desktop,
tablet and mobile widths. Changing width reuses both frames. Opening the
dialog requests the two private views on demand. Closing restores focus.

Both views require the existing page permission and a matching saved revision
and actor-specific draft version. A stale or unavailable pair shows a retry
action. The comparison excludes editor controls. No schema, published page
or default changes. Reverting this patch removes the comparison.

Verified in mobocom-app on localhost:3000. PostgreSQL visual-studio and
builder-history, TypeScript and architecture checks passed. React Doctor
reviewed six files with zero errors and 15 warnings including frame
sandboxing and editor complexity. Chromium verified distinct headings,
synchronized scrolling at 1440, 820 and 390 pixels, two requests across
the three widths, pointer and keyboard input, focus return, stale and
anonymous denial, error recovery and fixture cleanup. Scoped axe found
no violations in the dialog controls. Embedded content and native touch
devices were outside that check. Older revisions remain a separate step.

## Curated Journal and product lists — 2026-12-29

In a posts or products block, search the public catalog by name or slug,
browse additional results, and include or exclude up to 24 entries.
Manual order supports dragging the title or using the up/down buttons.
The same query fields travel together through presets, history and local
overrides. Clear the selection to return to automatic listing.

Selections stay inside the existing listing scope. The server restricts
explicit picks to public entries, checks article prices and membership
rules, and filters before ordering and paging. Manual pages read at most
24 matching rows. The picker requires the page permission and checks
module, maintenance and storefront availability. It returns only IDs
and localized titles under private no-store. Existing documents still
work without these fields. No schema or live default changes.

36 focused tests passed. Connected PostgreSQL visual-studio verified
permissions, hidden and stale IDs, paid and restricted articles, filters,
offsets, counts, ordered pages, query revisions and disabled store.
TypeScript and architecture passed. React Doctor completed five files
with no errors, eight warnings including the abortable title lookup,
and no skipped checks. Runtime comparison covered 6,378 files with
only generated tsconfig.json differing.

Authenticated Chromium on mobocom-app:3000 verified public search,
clear, adding, drag in both directions, move buttons, selected title
recovery, saving and reopening the selection. Both 1440 and 390 px
previews matched the ordered five articles, three products, six
remaining article cards and server expansion from two to four to five.
No scoped axe findings or overflow at 264 px. Temporary draft and
account removed. See var/studio-curated-browser.json. Physical touch,
other engines and publication remain unverified.

## Journal tags and related article and product feeds — 2026-12-29

Article tags reuse the exact primary and secondary categories displayed
below the story. The inspector searches the existing bilingual category
catalog. Select up to eight tags or follow the full current article set.
The match can require any, all or none. A section filter still expands
its descendants separately. Missing context, invalid IDs and deleted
selections return an empty list. Removing the filter restores normal
listing. Authors and tags each keep their local mode when a linked
query changes, including reset and older revisions.

The Journal supplies already resolved public item references. A story
can list its linked products and other stories sharing a typed item.
A product can show stories referencing that product. Keys, public grid
rows, counts and facets account for the same scope. The server owns
context and always excludes the current story. Existing listing and
store eligibility rules apply. No migration or publication. Clear
these filters in the inspector to revert. Preserve the drafts and
settings when rolling back code.

32 builder-interactive and three preset tests passed. The connected visual-studio
scenario covered primary and assigned tags, nullable category,
unavailable selections, hidden and draft rows, typed item collisions,
store off, query history, facets and paging. TypeScript and architecture
passed. Runtime parity covered 6,372 files with generated tsconfig.json
the only difference. React Doctor completed five files with no errors,
10 warnings in inspector and PostPage and no skipped checks.

Authenticated Chromium in mobocom-app on port 3000 exercised selection,
search, removal, clear, changing widgets, save, related product and
article URLs, and load more from two to four rows. The 1440 and 390 px
previews returned five and zero current-tag matches respectively.
Scoped axe found no violations in the 264 px tag panel. The shared-item
positive match ran in PostgreSQL. Local stories had no shared product
for a positive browser example. Private fixture drafts and account
removed. See var/studio-related-browser.json and var/studio-grid-tags-doctor.json.
Cross-browser, additional locales and publishing real defaults remain open.

## Selective recovery of page settings — 2026-12-29

During draft conflict review, compare the current and saved header,
footer and eligible article style independently. Select settings alone
or combine with section and block choices. A missing saved choice
restores the site default or plain article style. The editor shows only
settings supported by that type of page. Unselected values, page code
and the local design marker stay in the draft. Use Undo or discard the
private draft to revert before saving. No migration or automatic save
to the shared page.

Seven merge cases passed, including layout-only recovery, removal of
article style, no code transfer, stale and invalid settings. Connected
builder-history and visual-studio, TypeScript, architecture and source
parity passed (6,368 files, generated tsconfig.json excepted). React
Doctor completed both files with zero errors and 13 warnings on complexity,
lookups, component size and loading effects.

Two temporary admins on mobocom-app:3000 verified isolated drafts, saved
preview, keyboard selection and clearing, merging the saved header while
keeping the local footer, mixed field and section changes, undo, redo,
a further 409 conflict and explicit save. Chromium measured zero horizontal
overflow and scoped axe reported no violations at 390 and 1440 px. The
first run reloaded during development compilation. Preloading the preview
and waiting for the editor to settle resolved it. Receipt
var/studio-layout-merge-browser.json. Temporary fixtures removed.
Article style recovery has unit coverage only. Three-way comparison
and individual collection rows remain open.

## Public Forum layouts and destination search — 2026-12-29

The design manager now offers 58 destinations. Forum moderation access
is required alongside the existing design manager permissions for these
13 new defaults. They cover members, categories, rankings, badges, clubs,
search, activity, groups, the public staff directory and four public topic
lists. The latest list also serves the original paginated Forum URL.
The Forum owner still controls each viewer's queries and actions.
Navigation and sidebar stay outside the editable main column. Scoped
category and tag lists, personal feeds, private messages and staff tools
are unchanged. Restore the native page in the picker to roll back. No
migration or live publication.

The search box uses the editor's Persian text normalization. It filters
only permitted destinations by name, group and path. Enter selects a
single result. Escape restores the options. Filtering does not switch
the active design. Forum and member search accept a sample query.
Native member names use lowercase. The scoped builder width fix keeps
content inside the Forum column when the sidebar is present.

Five unit cases passed. Connected site-identity-homepages covered denied
selection and reset without forum.moderate, target isolation, selection,
removal and document retention. Connected visual-studio, forum-board-index,
forum-members-groups and forum-activity-stream passed, including member
and guest visibility rules. TypeScript, architecture and source parity
passed with generated tsconfig.json the sole difference in 6,368 files.
React Doctor checked 24 files, zero errors, ten warnings on complexity,
fetching, date formatting and list keys.

Authenticated Chromium on mobocom-app:3000 verified all 13 previews,
390 and 1440 px layouts, native controls, hidden or duplicate placements,
keyboard and Persian destination search, search sample apply/reset
and scoped axe checks for destination and sample controls. The original
category preview exceeded its column by 152 px. After correction the
viewport checks passed. A development server disconnect split the run
after five previews. The next run resumed at Forum search. See
var/studio-forum-directories-live.log and var/studio-forum-directories-browser.json.
All 13 unassigned routes returned native content. Temporary fixtures
removed. Published appearance and full paging in browsers remain open.

## Media directories and calendars — 2026-12-29

Eight more independent layouts bring the manager to 45 destinations.
Music albums, public playlists and software releases keep their own
searches. Game rankings, franchises, game release dates, episode air
dates and film release dates use native filters. Only searchable pages
offer a sample query. The Cinema owner chooses the layout with the same
normalized kind as its data. Previews dispatch to the exact public view
after module and maintenance checks. Artist and cast redirects remain
with /celebrities. The personal playlist manager stays separate.
No migration or publication. Restore the original design in the picker
to roll back without losing the template.

Passed five destination/identity cases, two owner wiring and section
name checks, connected site-identity-homepages and visual-studio,
TypeScript, architecture and parity across 6,358 files except generated
tsconfig.json. React Doctor completed all 17 affected React files with
zero errors and three warnings for complexity and date formatting.

Authenticated Chromium on mobocom-app:3000 verified eight draft previews,
unassigned public pages, local directory searches, the personal playlist
link, game ranking and month links, film and episode calendar links,
hidden and duplicate slots, album editor apply/reset and scoped axe on
picker and sample controls. Viewports included 390 and 1440 px. Temporary
fixtures removed. Session fetch warnings recurred near preview navigation
without an observed logout or missed save. Receipt var/studio-directories-browser.json. Public
activation was exercised in isolated PostgreSQL. Published browser
appearance, full pagination and other locales remain open.

## Independent media browse layouts — 2026-12-29

The destination picker now covers 37 targets. Six new surfaces reuse the
existing section permissions and public views. Assign one layout per list
for Cinema, movies, series, games, music and software. The exact Cinema
kind selects the corresponding surface. Each defaults to its native page.
Entry conditions are rejected. No migration or new public URL. To roll
back, restore the original layout in the destination picker. Documents
remain available. Native filters, listing and pager move as one unit.
Grouped, hidden or missing slots fall back to the original body below the
layout. Samples change the preview query only.

Passed five destination/identity tests and the section-name regression,
connected site-identity-homepages and visual-studio, TypeScript,
architecture and source parity (6,350 files, generated tsconfig.json
excepted). PostgreSQL covered selection, removal, document retention,
denied Cinema access and mismatched surfaces. React Doctor reviewed 16
files with no skipped checks, zero errors and 30 warnings including
complexity and effect/fetch findings.

Authenticated Chromium on mobocom-app:3000 checked all six draft previews
and unassigned public responses, including Cinema kinds, 390 and 1440 px
viewports, a hidden music slot, duplicate game slots and movie editor
search apply/reset. Scoped axe found no violations in the picker or sample
controls. The first run hit a Next development worker memory restart.
The rerun separated public requests from browser previews and waited for
the picker to reload. Two client session fetch warnings appeared on
leaving the editor. Login, save and preview succeeded. Temporary fixtures
removed. No local publication.
Browser receipt var/studio-media-browse-browser.json. Published visual
coverage and live pagination remain open.

## Journal author filters — 2026-12-29

In a Journal list, choose up to five authors or use the current article
author. Include or exclude their stories. An absent current author or
invalid selection yields no matches. Exclusion keeps uncredited posts.
The article itself remains excluded. The same predicate scopes local
lists, server results, category choices, counts and progressive loading.
Named queries, revisions, copies and linked overrides retain the selection
and matching rule together. Older queries default to all authors.

The existing template GET handler checks page permission and builder
availability. The picker returns only IDs and public names, requires an
open Journal, excludes erased accounts and checks up to 16 recent public
posts per candidate for direct pricing and membership rules. An author
whose only eligible story is older can be omitted. Unavailable selections
remain removable. No migration, new permission or publication. Select
All authors to roll back.

Passed 30 interactive tests, connected visual-studio and builder-history,
TypeScript, architecture and source parity (6,346 files with generated
tsconfig.json the only difference). PostgreSQL covered the picker guard,
module-off behavior, equal display names, private and restricted stories,
missing author context, current article exclusion, uncredited posts,
facets, counts and incremental loading. React Doctor reviewed five React
files without skips or errors and reported 14 warnings including component
complexity, data fetching and labels.

Authenticated Chromium on mobocom-app:3000 exercised search with and
without matches, adding and removing a second writer, switching modes,
saving and resolving names. The inspector had no overflow or scoped axe
violations. Two private article previews at 1440 and 390 pixels matched
the expected public links for four separate lists, including current
author, exclusions and server expansion from two cards to four. Disposable
staff and template removed. Local receipt `var/studio-grid-author-browser.json`.
Published route behavior and other browser engines remain unverified.

## Load more and infinite scroll — 2026-12-29

Choose either option under Page navigation in a paged Journal or Products
block. Manual loading focuses new cards for keyboard users. Infinite scroll
uses forward scrolling near the controls, with pause, resume and manual
fallback. The visitor can return to fewer results. Changing search or
category starts at the first group. Grid, Masonry and Carousel use the
same approved result set. Carousel opens at the newly loaded group.

Server links retain the current filters and page. The existing query
recomputes the public selection, limits each set to 48 cards plus one
lookahead row and offers an explicit next set. Earlier sets remain
reachable. Live changes to ordering or publication can change results.
The two bundled card templates now use repeatable style selectors.
Rollback by selecting Previous and next. No migration, permissions
change, new API, automatic publication or change to existing defaults.

Passed 29 interactive tests including a regression for selectors across
fresh module loads. Connected visual-studio and builder-history passed.
PostgreSQL checked both sources with 52 matches across a 48+4 boundary,
zero duplicate ids, no count queries for incremental loading, filters,
exclusions and disabled Shop. TypeScript and architecture checks passed.
React Doctor analyzed nine React files without skips or errors, with 13
warnings including complexity, labels and index keys. Source parity across
6,342 files differed only in the generated tsconfig.json.

Authenticated Chromium on mobocom-app:3000 exercised saving both modes,
the editor canvas, initial server markup, local and server loading,
keyboard focus, carousel position, restoring a server URL, empty search
and reset, a partial final group, collapsing results, automatic loading,
pause, manual loading while paused and resume. At 390 and 1440 pixels
the controls had no overflow or scoped axe violations. The disposable
fixture was removed. Local receipt `var/studio-grid-more-browser.json`.
The 48-card boundary was exercised in PostgreSQL and domain tests.
Other browser engines and network failure injection remain unverified.

## Journal and Shop card layouts — 2026-12-29

Use List presentation on a posts or products block. Grid is the existing
default and the rollback option. Carousel reuses BuilderDeck for the
current page of approved cards. Change the visible count on each device,
gap, step, indicators, transition, duration, loop and swipe. Masonry keeps
the server grid until card sizes are available and observes the intrinsic
border boxes of the original links. The browser packs rows in two-pixel
increments without changing keyboard order. Both modes preserve alternate
designs and remember grid-only spans. Neither changes named query values,
permissions, public defaults or data storage. No migration or automatic
publication.

Passed 28 interactive tests, connected visual-studio and builder-history
checks, TypeScript in mobocom-app and architecture boundaries. React Doctor
reviewed all seven changed React files with zero skips, zero errors and 12
warnings including component complexity, labels and index keys. Runtime
parity differed only in the generated tsconfig.json.

Authenticated Chromium on mobocom-app:3000 used disposable staff and a
private template. Checked saved inspector settings, the canvas, server
markup and preview with local and server lists. Verified alternate cards,
empty results, page changes, RTL keyboard navigation, focus recovery across
breakpoints, reduced motion, emulated touch swipes, disabled swipe and
opening a card by tap. Verified masonry after a card height change, local
filtering and server pagination. At 1440, 900 and 390 pixels the measured
columns were 3, 2 and 1 with no horizontal overflow or scoped axe findings.
Local receipt `var/studio-grid-layouts-browser.json`. The fixture was
removed. A development WebSocket reconnect during editor startup
required a page retry before interaction. Physical touch hardware, other browser engines and public
publication remain outside this preview check.

## Numbered navigation for Journal and Shop — 2026-12-29

Enable local paging or choose Server in a posts or products block and
choose Page numbers and jump. Each block owns the control style, even
when its content query is linked. Local lists use the filtered card count.
Numbered server lists count only the final public selection, subtract the
initial offset and cap navigation at 10,000 pages. A stale page can return
to the last available page. More than seven pages expose direct entry
with Persian, Arabic or Latin digits. Restore Previous and next to roll
back. No migration, new permission, automatic publication or changes to
existing public defaults.

Passed 27 interactive tests, connected visual-studio and builder-history,
Docker TypeScript, architecture boundaries and source parity except the
generated tsconfig.json. Prisma instrumentation confirmed zero count
calls for local lists, arrows or disabled Shop, and one bounded count for
each numbered server list. Connected coverage included exclusions,
restricted rows, search, combined category filters, skips, exact and
partial final pages, stale page numbers and empty results. React Doctor
analyzed six files with no skips or errors and 12 warnings including
complexity, inspector labels and form handling.

Authenticated Chromium on mobocom-app:3000 saved a disposable private
template and exercised the pager in the canvas with card links blocked.
In the standalone preview 12 local cards produced six pages. The Journal
had 12 server pages with one final item. Shop had 10 full pages after an
offset of one. Verified keyboard focus, invalid input, three digit sets,
search reset, multi-category filtering, recovery from page 234, other
grid state and native query and fragment retention. All three pagers fit
359 px at a 390 px viewport. No scoped axe violations or page errors.
Removed temporary records. Local evidence var/studio-grid-pages-browser.json
and var/studio-grid-pages-mobile.png. This was a Persian Chromium check.
No physical device, additional locale or publication was exercised.

## Journal category filters — 2026-12-29

In the Posts inspector enable category filtering and choose Category
matching. Primary remains the default. Opt in to one assigned category,
any selected category or all selected categories. Local and server lists
use distinct category IDs and accept up to five choices. Shared queries,
history, overrides and copies include the mode. Earlier kit entries default
to primary. The public route retains native parameters, other lists and the
fragment. Only opted-in local lists fetch extra memberships. The server
compares membership inside the public scope and offers up to 100 relevant
categories. Unavailable card covers use the existing fallback in the
original image area.

All 26 interactive tests, connected visual-studio and builder-history,
Docker TypeScript and architecture checks passed. Connected cases covered
primary and secondary membership, duplicates, intersection, union, paging,
search, exclusions, hidden, scheduled and draft posts. React Doctor
analyzed seven components with zero errors or skips and 12 warnings
including component complexity and the existing form submission pattern.

Authenticated Chromium on mobocom-app:3000 saved a disposable private
template. Two real public Journal categories matched four local posts
with Any and the same two posts locally and on the server with All.
Verified keyboard selection, five choices, reset, single-category paging
and independent grid states on the same URL. On a 390 px viewport all
four filter areas fit 359 px. Scoped axe returned no violations, no page
errors or broken covers remained. Temporary account and template removed.
Local evidence var/studio-secondary-facets-browser.json and
var/studio-secondary-facets-mobile.png. No public template was activated.
English and physical touch devices remain unverified.

Choose Primary and save to roll back the filter mode. No schema changes,
new permissions or production deployment. Numbered navigation and more
taxonomy types remain open in the capability matrix.

## Named queries for Journal and Shop lists — 2026-12-29

Editors can copy or link a saved content selection, override individual
fields and return one or all to the shared settings. Each block keeps
its own title, grid, cards and fallback snapshot. Settings managers can
save, rename, update, archive, reactivate and preview previous values
before restoring them. Changes to a shared query can affect published
lists after the existing cache refresh. Archive hides a definition from
new links. To roll back, restore an earlier revision or detach the block
and save its settings. No migration, automatic publication, permission
change or change to unlinked pages.

The existing design kit holds up to 48 definitions including archives.
The renderer resolves links before public data selection. The settings
route retains origin, module and permission checks, versioned updates,
transactional history and strict audit. Restores keep the current name.
A palette write cannot modify the shared queries.

All 26 interactive tests, architecture boundaries, Docker TypeScript and
connected visual-studio and builder-history passed. Connected checks
cover stale writers, audit rollback, editor denial, history isolation,
type rejection, archived guards and palette preservation. React Doctor
checked seven files with no skipped checks or errors. Fourteen warnings
remain in inspector.tsx and kit-panel.tsx.

Authenticated Chromium on mobocom-app:3000 used a disposable private
template and temporary settings manager. Verified copy, link, selective
and full reset, two history previews and restores, archive, reactivation
and detach. The saved preview rendered eight articles across changes to
server and local paging. The sort override survived both restores.
A Shop query with the same name was isolated and the product kind
override persisted. No page errors or scoped axe violations. Panel
width matched content width at 264 and 304 px on desktop and phone.
Temporary records removed. Local receipt var/studio-named-queries-browser.json.
This did not exercise a live storefront publication or every locale.
Remaining feature families are tracked in the capability matrix.

## Hero and call to action bindings — 2026-12-29

The existing binding owner now exposes nine Hero targets and four Call
to action targets. Text fields support localized projection and decorations.
Covers and links reuse the existing address restrictions and manual fallback.
Clear one field or the block to restore manual input. No new provider,
permissions, migration, publishing or default change.

All 25 interactive tests, connected visual-studio and builder-history,
architecture and Docker TypeScript passed. React Doctor checked the
inspector without skips, warnings or errors. Authenticated Chromium on
mobocom-app:3000 used a disposable article template with two existing
article samples. Verified the Hero cover and alternative text, both
blocks' titles, descriptions, labels and links, reset and undo, manual
fields and original template slots after save. The Hero panel had no
scoped axe findings and no overflow on desktop or at 390px. Fixtures removed.
Local receipt var/studio-hero-bindings-browser.json. Additional destinations
and languages need separate browser coverage.

## Shared section scroll progress — 2026-12-29

Motion timing can follow the containing section instead of each layer's
own viewport pass. Only opted-in sections declare a named CSS view timeline.
Layer-specific ranges, device suppression and focus behavior stay intact.
Load and repeat effects retain their clock. A layer falls back to its own
view timeline if the named timeline feature is unavailable. Switch back to
This layer to opt out. Existing designs and published defaults are unchanged.

All ten motion tests, connected visual-studio and builder-history, architecture
and Docker TypeScript passed. React Doctor checked two components without
skips or errors and flagged one complexity warning in MotionTiming.
Chromium on mobocom-app:3000 measured three differently positioned layers
at 35%, 50% and 65% of one section's scroll pass. They matched at each
position (-58.49, -44.99, -31.49 px). Switching one to independent progress
changed its displacement. Undo, focus, reduced motion and save/reload
passed. Scoped axe found no violations. The temporary draft and user were
removed. Local receipt var/studio-timeline-browser.json. Cross-browser and
physical device coverage remains open.

## Connected motion paths — 2026-12-29

MotionPath now supports splitting a cubic segment into two with a shared
waypoint, up to four segments. The editor keeps three editable points on
the selected segment, shows inactive segments, and retains per-path timing
when changing presets. The renderer uses equal progress per segment,
one easing pass and explicit joins. Existing single curves keep their
25 frames. Select a preset to return to a single curve. No migration or
default change. Older clients only understand the first segment.

The 12 motion and appearance tests, connected visual-studio and
builder-history, architecture, Docker TypeScript and React Doctor passed.
Doctor analyzed one component without skipped checks or warnings.
Authenticated Chromium on mobocom-app:3000 used a disposable template.
Verified splitting to the limit, removal, reset, keyboard and drag edits,
undo, saved reload, disabled mobile motion, focus and reduced motion.
The load midpoint reached (47,-55) and the scroll midpoint reached
(46.68,-54.96) before returning to rest. No scoped axe findings or mobile
panel overflow. Fixture removed. Local receipt var/studio-segments-browser.json.
Other engines and real touch hardware remain outside this check.

The public frame recheck on this candidate returned 200 for the Shop,
Magazine and Search and 404 for a missing section. The 404 had noindex
and recovery links. No page errors were captured. The prior React dev
timing error did not reproduce. Its cause is still unconfirmed.
Local receipt var/studio-public-frames.json. This verifies native fallback,
not all placements with published custom templates.

## Selective draft recovery — 2026-12-29

The editor keeps its own draft and accepts selected saved sections or groups
of fields on matching widgets. The comparison shows names and opens the
latest authorized saved preview separately. Whole-document recovery remains
available. The merge stages one undoable change using the reviewed revision,
with no new write endpoint, publication or migration. Use Undo to restore
the previous draft or revert this slice to remove selective controls.

Five merge tests cover identity, bindings, incompatible fields, section
placement, comparison tables and limits. Connected visual-studio and
builder-history, architecture and Docker TypeScript passed. React Doctor
checked two files with no errors, no skips and 12 warnings. Chromium on
mobocom-app:3000 used two temporary administrators and a draft template.
Verified saved-only preview, keyboard choice and clear, one field plus one
added section, draft isolation, Undo/Redo, a later 409 and explicit save.
No axe violations or horizontal overflow in the panel at 390 and 1440px.
Dev reload messages were filtered in the final test after route compilation
interrupted an earlier run. Temporary fixtures removed. See local receipt
var/studio-merge-browser.json. More granular table rows, layout fields and
automatic three-way conflict inference remain open.

## Hotspot interaction — 2026-12-29

Each image point can open on deliberate mouse hover or keyboard focus.
Click, tap or Enter pins the card. Escape dismisses it without reopening
on restored focus. Manual points keep their previous behavior. The editor
permits point and dismiss clicks without enabling preview navigation.
An explicit save during initial frame loading requests fresh HTML.

Verified on mobocom-app:3000 using a temporary draft and administrator.
Chromium delayed the first preview bundle, saved before it loaded, checked
the newer frame and its first point, then pinned and dismissed inside the
editor. A separate private preview covered mouse travel into the link,
outside dismissal, keyboard focus and Escape, a legacy caption, and
emulated touch at 390px. Scoped axe found no violations. Fixtures removed.
24 interactive tests, connected visual-studio and builder-history, architecture
and TypeScript passed. React Doctor checked five files without skips or
errors and reported 12 warnings in editor.tsx and ImagePoints.tsx.
Receipt var/studio-hotspot-interaction-browser.json. To roll back a point,
select click/tap. No migration or published default changed.

## Dynamic hotspot content — 2026-12-29

The image and its alternative text now accept entry bindings. Each of up to
24 markers has a separate title, description and link source, with text
prefixes and suffixes. The renderer projects only permitted fields, retains
manual localized values, and rejects unsafe bound addresses. These controls
do not expand the loop-card allowlist. Accessible names include the ordinal
so that points bound to the same title remain distinguishable. In live view
the selected widget's sampled cover travels over the existing same-origin
frame channel to the placement tool. Sample content is never stored.
The combined builder suite exposed an extra leading space in the CSS output
for scroll-only tracks. Removed the redundant separator without changing
the motion rules or relaxing the assertion.

Passed 66 builder tests, connected visual-studio and builder-history,
architecture and full container TypeScript including the preceding map
change. React Doctor reviewed eight files without skips or errors. It
reported 19 warnings across editor, inspector and image points for
complexity, effects, fetch handling, labels and index keys.

Authenticated Chromium on mobocom-app:3000 switched two real article
samples, matched the loaded placement image URLs to the live covers,
verified independent bindings and undo, then saved and reread the manual
values, coordinates, marker and original slots. The test permitted local
media with a fixture fallback. It does not prove external image delivery.
No scoped axe violations, panel overflow or uncaught errors. An earlier
run blocked all images and got the unavailable branch. The final run
required a decoded image. Test account and draft removed. Receipt
var/studio-hotspot-data-browser.json. To revert content changes, clear
the point and image bindings. Older readers use the manual fields.

## Custom page frames — 2026-12-29

The 31st destination frames CMS pages at /p/[slug]. Use the main content
block once for the current page title, body, individual builder document
and attached form. The CMS owner keeps page access, template, translations,
header, footer, PDF and metadata. Exact page rules override the shared
frame. Publication requires cms.pages alongside the surface guard.
Samples expose only published titles and identifiers and recheck ID and
status on render. Direct preview can read the authorized editor's draft.
Only the active document supplies editing handles. Independent data loads
now run in parallel. No timing improvement was measured.

Connected visual-studio passed. site-identity-homepages first hit P2034
on concurrent creation of homepage drafts and passed on isolated rerun.
The scenario exercises exact and default rules, sample exclusions, stale
drafts and reset. Focused destination and CSP tests passed. React Doctor
checked four files, no errors or skips. Three warnings cover complexity
and fetching in an effect. Container TypeScript and architecture passed
before the final map change. Local TypeScript for csp.ts and the local
architecture check passed after it.

On mobocom-app:3000 Chromium showed six public samples, one contact form
and one title per contact/privacy preview. An unpublished page was absent
from samples, returned 404 publicly and opened directly for the editor.
No scoped axe violations or overflow at 1440/390 in the destination
manager. Dev login retried after a server memory restart. Preview CSP
initially blocked the contact map. Both numeric and surface preview
requests now permit the exact OpenStreetMap embed endpoint. A second
browser run verified both using local interception. External map service,
image downloads and form submission were not tested. No public defaults
were changed. Receipts var/studio-content-pages-browser.json and
var/studio-content-map-browser.json. Remove the default and exact rules
to restore native framing. Revert the code only after removing any new
surface templates, since older readers do not know the new surface key.

## Independent archive defaults — 2026-12-29

The destination manager now offers 30 destinations. The existing shared
archive keeps its two permissions. Journal and Shop use their own section
permissions on top of manager access. A scoped draft starts with one blog
or shop include. The index rejects a second simple default in the same scope.
Advanced mixed rules stay in Theme Builder and block ambiguous changes.
Archive ranking stays category, section, shared, native. An unavailable
winner falls through to the next eligible design. No migration or public
URL change. Rollback by clearing the scoped defaults before reverting if
the previous public design is desired. Old versions understand these rules.

Focused destination and archive tests passed (5), as did connected
site-identity-homepages and visual-studio, TypeScript and architecture.
React Doctor checked the affected component with no skips or errors and
two warnings for DefaultDesign complexity and fetching in an effect.
Chromium on mobocom-app:3000 initially stalled switching destinations.
Local history navigation fixed the switch. Verified Back and Forward,
draft creation, scoped samples (7 Journal, 5 Shop), real owner listings
(23 posts, 21 products), and the shared view. No scoped axe findings,
overflow or uncaught errors at tested widths 1440 and 390. Asset downloads
were blocked in the fixture. The browser left current defaults unchanged
and removed its drafts and actor. Publication and reset ran in an isolated
PostgreSQL fixture. Receipt var/studio-archive-defaults-browser.json.

## Dynamic heading, image and button fields — 2026-12-29

The editor links individual properties to the owner's existing public
BuilderValues. Heading text, image descriptions, captions and both button
labels can include plain text before and after the value. Only a cover
may supply an image and only the entry address may supply a link. Accept
local paths and HTTPS using the image policy plus parsed host validation.
The renderer resolves per request without modifying the stored manual
values, locale fallbacks, owner slots or template settings. It makes no
additional content query. The schema discards unknown, incompatible and
orphan fields. A fully visible title-bound heading qualifies a loop card,
while author bindings, images and buttons remain outside the card rules.

The usual static publication projections still use the authored fallback.
Sample selection and testing the actual owner surface remain important.
Rollback by reverting the patch. No migration. An older editor can drop
bindings on save and a card relying on a bound heading alone falls back
to the built-in card on an older renderer. Back up designs before rollback.

27 focused interactive and transfer tests, connected PostgreSQL
visual-studio and builder-history, TypeScript and architecture passed.
React Doctor checked three TSX files without skips. Seven warnings remain
in inspector.tsx for labels, complexity, array keys and fetching in an
effect. Of 6326 runtime paths only Next's tsconfig differed. Evidence in
var/studio-dynamic-fields-browser.json.
Authenticated Chromium on mobocom-app port 3000 verified two article samples
and reused the saved section on a product. Checked heading affixes, undo
after clearing, linked buttons, image src and alt attributes, static price
fallback, unchanged manual data, original slots and kit, and no panel
overflow on desktop or 390px mobile. Scoped axe passed after fixing reset
hover contrast. No page exceptions on the final run. Asset requests were
blocked, so actual image delivery remains unverified. Temporary user and
drafts removed.
The browser suspended development reloads during edits. One earlier
attempt lost its session request on a Next development memory restart.

## Interrupted save recovery — 2026-12-29

A development save failed at the strict audit write after 5604 ms. The
standalone builder transaction now has a 10 s limit. Supplied transaction
clients retain their caller's limit. The document claim, permissions,
revision, draft cleanup and audit stay atomic. P2028 maps to a sanitized
503 BUILDER_SAVE_INTERRUPTED. Other failures and revision conflicts keep
their existing handling. The editor releases busy in finally, so the live
preview can sync the latest private draft. Only an explicit save retries
the public write, using the current document and version checks. Separate
draft or revision conflicts keep their existing controls.

Rollback by reverting this patch. No migration. A rollback restores the
default transaction limit and generic failure handling. The extra time
can hold locks longer. It cannot prevent every timeout or development
server restart. A disconnected client may still need to compare versions.

PostgreSQL visual-studio injected P2028 during strict audit with a pending
private draft. All writes rolled back. Retry created one audit and revision
and cleared the matched draft. Builder-history passed. TypeScript and
architecture checks passed. React Doctor ran without skips and reported
11 editor warnings for size, complexity, loading and effects. Of 6323
runtime paths only Next's tsconfig differed. Local receipt in
var/studio-save-recovery-browser.json.
Authenticated Chromium on mobocom-app port 3000 received a synthetic
interrupted response to the first save. A newer edit reached the real private
draft without changing the saved design. An explicit keyboard retry used the
correct revision and current draft token and persisted the newer edit. No
automatic replay, no page exceptions or scoped axe violations, no overflow at
390px. Temporary user and draft removed. Dev HMR messages were paused in the
test client after editor load. A console hydration warning in preview showed
a transparent caret style on a menu input during screenshot capture.

## Reuse feed queries — 2026-12-29

Journal and Products inspectors offer direct feeds of the same type from
the page or saved page templates. The selector shares the existing
authenticated template request with the card pickers and skips retired
article templates. It never follows nested references. A saved design can
share IDs with the current page. Only the selected object itself is omitted.

The existing widget schema normalizes order, category, limit, skip,
featured selection and product type. The current-section token resolves
in the destination. Pagination, page size and visitor filters are opt-in.
Applying updates the target in one history step, without copying titles,
card references, columns, styles or executable content. No new endpoint,
schema or link is stored. Reverting the patch removes the picker and keeps
any copied queries as standard feed settings.

Three focused tests, PostgreSQL visual-studio, builder-history and
site-identity-homepages, architecture boundaries and TypeScript passed.
React Doctor checked both TSX files. Seven warnings remain in inspector.tsx
for complexity, label controls, array keys and fetching in an effect.
No diagnostics in the new panel. Of 6323 runtime files, only Next's
tsconfig.json differed. See var/studio-feed-presets-browser.json.
Authenticated Chromium on mobocom-app port 3000 verified same-page Journal
selection, undo, optional navigation transfer, switching to Products without
duplicate keys, unchanged layout and kit, save and reload, a disabled
identical action and no overflow on desktop or 390px mobile. Scoped axe found
no violations. The saved source was a synthetic addition to the real template
GET response in the test browser. No shared library writes. Images were
blocked. The draft and user were removed.
An earlier attempt failed with P2028 during the atomic audit write under
development compilation load. The successful run does not resolve that
failure. The client filtered development HMR reload messages during review.

## Device choices by effect — 2026-12-29

MotionTiming now lists the active effects of a section, column or widget in
MotionDevices. The optional timing.disabledByEffect map is filtered by
builder-motion against nine active keys and three existing device names.
Turning off a device globally preserves its individual settings. Resetting
the grid leaves global switches and timing alone. Each change is undoable.
The CSS renderer groups matching track sets, shares sampled keyframes and
recalculates focus, timeline and composition lists. PointerEffects uses the
same gapless media queries. Reduced motion still wins over both controls.

Rollback by reverting the device change. There is no migration. Back up
documents before saving with an older editor that drops unknown settings.

20 focused motion, bulk and style tests passed in mobocom-app. Connected
PostgreSQL visual-studio and builder-history passed. TypeScript and
architecture checks passed. React Doctor checked three components with
no findings or skipped checks. Of 6318 runtime paths only Next's generated
tsconfig.json differed. Authenticated Chromium on mobocom-app port 3000 exercised all nine effects on
one heading at widths 1440, 820 and 390. Observed five, three and two tracks
respectively, with separate hover, mouse, surface and text behavior. Verified
reversible global switches, grid reset and undo, editor and OS reduced
motion, draft save and reload, unchanged kit, and no panel overflow. No page
errors or scoped axe violations on the device controls. Temporary user and
draft removed.
See var/studio-motion-devices-browser.json. Other engines and physical
touch remain open. The scoped axe result does not cover the authored
canvas. Check shimmer contrast on pale surfaces before publishing.

## Editable motion paths — 2026-12-29

Advanced styles now accept one validated cubic path with a fixed origin
as the endpoint. The start and two controls use bounded integer offsets in
physical pixels. Three presets, a draggable diagram, keyboard controls and
numeric fields share the same model for sections, columns and blocks.
Pointer changes commit on release. The save shortcut commits an active
coordinate or duration input and reads the current document reference.

The CSS renderer samples the cubic and easing curve together into 25 frames.
Only numeric coordinates and known easing names enter generated keyframes.
The path has its own load duration, delay and scroll range. Existing motion
timing owns easing and device filters. Composition and focus rules follow
the actual track list in each support branch. If additive composition is
unavailable, existing parallax or float takes precedence. The shared style
library does not propagate motion. Account placements keep interactive tools
outside a moving path. Roll back with Undo or remove the path. Older code
ignores path data and may discard it on resave. No migration or public
default change.

Verified 21 focused cases covering bounds, composition, existing motion
recipes, batch operations and account fallback. PostgreSQL visual-studio,
builder-history and site-identity-homepages passed in the isolated database.
Architecture, security and TypeScript passed. React Doctor checked four
components with no errors or skips. 13 existing warnings concern editor
complexity and effects. Scoped axe found no violations in the path controls.

Authenticated Chromium on mobocom-app port 3000 verified keyboard and
pointer changes, drag undo and redo, preset reset, removal, timed replay,
real viewport scrolling, focus, reduced motion and disabling mobile effects.
The linear midpoint measured (-31.25, -48.75) px on a sampled load animation
and (-31.32, -48.73) px on scroll. Saving with Ctrl+S from the active input
kept the last coordinate after reload. At 390 px the inspector measured
280 px without horizontal overflow. Development HMR was blocked in the
test browser after a reload interrupted an earlier attempt. Temporary records
were removed. Other browser engines and real touch hardware remain open.

## Entrance sequences — 2026-12-29

Multi-select now owns a bilingual entrance timeline. The plan follows layer
order through existing nested containers or checkbox insertion order. It
also supports reverse and symmetric orders. It scales overlong delays to
3000 ms and viewport entry windows to integer percentages. One batch action
writes the existing advanced style and timing fields on eligible blocks.
Removing an entrance keeps unrelated effects. Animation CSS bypasses the
entrance when a control gains focus. No new browser runtime, stored schema,
shared setting, permission or migration is required.

Load triggers run on a clock. View triggers depend on each block's position
and browser scroll timeline support. Neither changes the grid or reorders
the document. There is no persistent sequence group. For rollback use
Undo, a previous document revision or remove entrance motion from the
selection. Reverting the inspector leaves standard per-block motion readable.

Scoped checks passed for 13 bulk and motion cases, TypeScript, architectural
boundaries and PostgreSQL visual-studio and builder-history on an isolated
database. React Doctor reviewed three components with zero errors and no
skips. The 12 warnings were in the existing editor, including size and effects.
Authenticated Chromium on mobocom-app port 3000 exercised a temporary page
template with three animated blocks and an untouched control. Verified
selection order and labels, matching timeline widths, one-step undo and redo,
replay and focus during a delayed entrance, preview and system reduced motion,
reversed entry windows, intermediate opacity during actual scrolling, removal,
undo, save and reload. Scoped axe found no violations. The kit was unchanged.
At 390 px the tools menu now closes and returns focus to its summary when
opening batch actions. The sequence panel measured 282 px without overflow.
An interrupted response exposed an unchecked document read. A simulated
HTTP 200 with truncated JSON now shows Retry. Retrying fetched the saved
draft design with the same entry windows and no page errors.
No publication or full release checks. Hardware and other engines remain open.

## Linked styles and appearance history — 2026-12-29

The existing kit owns up to 48 custom styles, including archived entries.
Sections, columns and widgets keep a stable style ID and sparse overrides.
The renderer resolves the same kit for nested designs. Only validated type,
padding, colour, background, border, radius and shadow fields propagate.
Clearing a local group can mask inheritance. Detach resolves the current
values and retains references to kit colours. The inspector also offers
three read-only starter styles.

Existing editor permissions can read the palette and apply styles.
settings.manage owns shared changes and history. Each write checks the
current style version. The settings transaction keeps content revisions and
strict audit together. A restore copies appearance only, increments the
version and records another revision. Up to 50 revisions are retained.
The preview reads a fresh kit and the public cache can take 30 seconds.

Verified in mobocom-app with a disposable database for visual-studio and
builder-history. Checks include concurrent writes, old palette clients,
auditing failure, permissions, stale restores and reversing a restore.
All 41 builder tests, TypeScript, architecture and security checks passed.
React Doctor reviewed six files without errors or skips and reported 22
warnings, including component complexity and effect handling.
Authenticated Chromium on port 3000 used a temporary editor and page
template draft. Verified measured local and inherited spacing, detach,
undo and redo, clearing a border, save and reload, failed kit read with
retry and read-only protection. The manager comparison, cancellation and
confirmation used intercepted kit responses. Scoped axe returned no
violations in either panel. Temporary records were removed and the real
kit remained unchanged. No live shared style or default was published.

Rollback by reverting the implementation after preserving the kit and linked
documents. Older code will ignore the shared appearance and may strip links
on resave. No schema migration. For an individual mistake prefer the style
history or detach. Impact counts, cross-device comparisons and comparative
benchmarks remain open.

## Article and product default destinations — 2026-12-28

The default design picker now has 28 registered destinations. The two
new owner frames reuse single-post and single-product templates and their
classic presets. Article management requires cms.posts and product management
requires cms.products alongside the existing manager permissions. Only current
article templates qualify. Publication rechecks availability, maintenance
and the storefront in the transaction. Mixed or competing general conditions
block simplified selection. Theme Builder retains its ranked rule handling.
Manual entry designs and specific conditions continue to win over defaults.
Reverting the picker changes removes the shortcuts. Existing templates stay
in Theme Builder. Reset a default in the manager to withdraw its assignment.

Three domain cases and PostgreSQL site-identity-homepages passed, including
denied access, disabled storefront, activation, replacement, stale revision,
manual and exact precedence, conflict and reset. Container TypeScript,
architecture, security and diff checks passed. React Doctor reviewed one
file with two warnings on DefaultDesign and no errors or skips. Of 6305 paths
only Next-generated tsconfig.json differed. Chromium on mobocom-app:3000
verified 27 exact choices for the test role without forum.moderate out of
28 registered destinations. The initial assertion incorrectly expected all
28 for that role. The corrected test compared every allowed ID. It created
private drafts, canceled both confirmation dialogs, sent no selection writes
and verified unchanged assignments. Scoped axe and overflow checks passed
on desktop for articles and at 390px for products. Image and media requests
were excluded. Removed fixtures. See var/studio-single-defaults-browser.json.
Public switching was exercised in disposable PostgreSQL only.

## Article and product previews — 2026-12-28

The authenticated template editor and private frame share single-preview-samples.
Current article designs use live public posts, including secondary category
membership. Active direct prices, membership rules, member-only access and
restricted audiences disqualify an article. Products require public access,
approval, activation and the storefront. Both respect closed sections and
module state. The query combines positive conditions by union and vetoes
matches before paging, including descendants. Explicit choices come first.
Up to 16 recent choices follow. The article pool examines at most 64 recent
candidates before batched price and membership checks. Older matches can be
absent from this convenience list. An unavailable or stale choice renders
the document with editable placeholders. Individual document editing,
public assignments and checkout are unchanged.

The PostgreSQL visual-studio fixture exercises exclusions, explicit entries
outside the recent page, category membership, price, membership, scheduling,
unpublished and restricted states and storefront availability. It and
builder-history passed. Seven domain cases, TypeScript, architecture,
security and diff checks passed. React Doctor checked three components
with 12 existing editor warnings, no errors or skips. Of 6304 runtime paths
only Next-generated tsconfig.json differed. Chromium on mobocom-app:3000
verified 16 choices per template, changed headings, reset, stale selection
and placeholders. No Admin writes during sample changes and no change to
drafts, revisions or documents. Scoped axe and overflow checks passed on
desktop and 390px. Temporary fixtures removed. The harness excluded image,
media and unrelated requests. No purchase, delivery, screen reader or
physical device check. See var/studio-single-samples-browser.json.
Rollback by reverting this change. No migration or persistent sample.

## Private detail samples — 2026-12-28

The authenticated editor and preview share the media sample resolver. Movie,
series, track, album, game and software designs list eligible explicit entries
in rule order followed by up to 16 recent choices when allowed. Exclusions
apply before pagination. Module, maintenance, section visibility and live
audience checks run again in the preview. A stale selection keeps the design
editable. Only the key and title reach the picker. Account and dashboard
editing remain separate. No migration or public assignment changes.
Revert this follow-up to remove the detail selector.

Seven visual studio cases, architecture, security, container TypeScript,
PostgreSQL visual-studio and builder-history passed. The connected fixture
checks kind, exclusions, private and unpublished entries. React Doctor
checked three files, with 12 editor warnings and no errors or skips.
Runtime parity differed only on generated tsconfig.json out of 6304 paths.
Authenticated Chromium on mobocom-app:3000 read all six catalogs and checked
that account and dashboard returned no catalog. The movie editor changed
and reset a real title, kept the document, draft and revision unchanged
with zero Admin writes, and rejected the previous choice after a display
rule excluded it. Scoped axe and overflow checks passed on desktop and at
390px. Each of the five other editors displayed the initial title and changed
its heading to the selected record with unchanged drafts, revisions and
documents and no Admin writes. After a Next dev reload interrupted the first
series run, the follow-up warmed frames and blocked image and media requests.
It does not establish media playback or image delivery. The integrated
archive and search scenarios passed again with the same controls. Temporary
fixtures removed. See var/studio-detail-samples-browser.json and
var/studio-detail-extra-browser.json.

## Private archive and search samples — 2026-12-28

The authorized builder GET includes eligible archive labels and opaque keys
only for archive templates. Both the editor catalog and private preview use
the current module, maintenance and storefront checks and the public archive
condition scorer. A category inherits ancestor exclusions. The server resolves
a key against the current catalog before handing a slug to the listing owner.
An invalid or stale choice keeps the editable no-sample frame. The default
prefers the journal among eligible samples. No new public query parameter.

The search control applies an explicit term on Enter or Apply. Empty input
restores the original example. The private frame URL carries the sample, so
use non-sensitive examples. SearchView's preview path disables the search
log and history. The frame sets no-referrer. Like other request parameters,
the sample can still be present in infrastructure logs.

Six visual studio cases, PostgreSQL visual-studio and builder-history,
architecture, security, container TypeScript and diff checks passed.
React Doctor reviewed three components with 12 advisories in editor.tsx
and no errors or skips. Of 6304 runtime paths only Next-generated tsconfig.json
differed. Authenticated Chromium on mobocom-app:3000 verified real magazine
and store categories, search with special characters, reset and rejection
of stale choices after restricting the temporary template. No Admin writes
during sample changes. Drafts, documents and revisions were unchanged.
Scoped axe and overflow checks passed for the archive and search controls
and phone search. Receipt var/studio-preview-samples-browser.json. Earlier
attempts were interrupted by a Next memory restart and a dev hot reload.
Final run warmed both frames and excluded unrelated admin requests. Removed
temporary accounts and designs. Other engines and physical devices remain open.

Rollback by reverting the preview change. No migration or stored sample.

## Adjustable grid widths — 2026-12-28

The existing column and group layout accepts per-device widths in tenths
of a percent. Arrays must match the track count, sum to 1000 and keep every
track at or above 50. Invalid arrays fall back to equal widths on that device.
The server emits fractions after gaps. The placement planner still works in
track units. It is independent of the width ratios.

The active grid device follows the live preview. The editor keeps pointer
movement local until release. A guarded same-origin preview message carries
numeric widths and scoped section, column and optional group IDs. The frame
checks those IDs and the active device and refuses mismatched track counts.
Transient sizing applies to one grid. Escape, capture loss, resize, refresh,
teardown and expiry clear the override. Divider edits preserve neighboring
totals and emit one undo step. Numeric input redistributes the remainder.
Changing track count drops mismatched ratios for that device only.

75 targeted cases, PostgreSQL visual-studio and builder-history, architecture,
security, container TypeScript and diff checks passed. React Doctor reviewed
six files without errors or skips and reported 12 advisories in editor.tsx.
Of 6300 paths only the Next-generated tsconfig.json differed. Chromium on
mobocom-app:3000 verified RTL drag in the frame and panel, Escape rollback,
keyboard changes, undo/redo, percentage input, equalization, parent/child
isolation, save/reopen, device selection sync and undo after a count change.
Measured 40/30/30 on desktop, 64.5/35.5 on tablet and 55/45 on mobile at
six widths, without overflow. Scoped axe passed on sizing controls.
Receipt var/studio-grid-tracks-browser.json. Temporary data removed.
Other engines, screen readers and physical touch remain open.

Rollback by reverting the sizing change. Preserve revisions before using
an older editor because it can drop the optional width arrays. No migration.

## Grid placement for blocks and groups — 2026-12-28

The existing GridSpan now accepts optional device-specific start coordinates,
rowsT and rowsM. Legacy rows remain the fallback. The planner works per
immediate sibling list and breakpoint. It reserves explicit rectangles in
layer order, clamps the starting track to available space and moves collisions
down to the first free row. A row without a column uses the first fitting
column. Unpinned items retain CSS auto placement. The renderer sets both axes
for every device so a parent pin cannot leak into a nested grid. The inspector
shares the planner, displays the resolved position and preserves source order.
The map shows pins only. Its four-row window follows the requested row to
preserve keyboard focus when a collision moves the actual position.

71 targeted builder, bulk, layer-move and interactive cases passed. Connected
PostgreSQL visual-studio and builder-history passed before the final map focus
and styling change. Container TypeScript and React Doctor (three files, zero
findings or skips) passed. Architecture, security and diff checks passed.
Of 6295 runtime paths only Next's generated tsconfig.json differed.

Authenticated Chromium on mobocom-app:3000 passed keyboard selection, collision
feedback, focus retention, unpin, undo/redo, frame position, save and reopen.
Scoped axe found no violations. Verified 4/3/1 columns, independent row spans,
nested automatic children, no intersection and no overflow in RTL at 1440,
1025, 1024, 768, 767 and 390 px. Test data removed. Receipt in
var/studio-grid-rows-browser.json. A previous attempt hit a Next development
memory restart at login. No container settings changed. Other engines, real
touch devices and screen readers remain open.

Rollback by reverting the grid placement change. No migration. Preserve a
revision before saving in older editors which discard the optional fields.

## Sticky layout by device — 2026-12-28

AdvancedStyle keeps the desktop edge and distance. Tablet and phone each
inherit from desktop or select another edge, a 0–300 px distance or Off.
The renderer emits disjoint rules after generated pointer effects and before
custom CSS. Active sticky columns and row widgets avoid cross-axis stretch.
Parent height still determines how far an element can stick.

Ran 58 focused builder, interactive, motion and look tests, PostgreSQL
visual-studio and builder-history, TypeScript, architecture, security and
diff checks. React Doctor covered all three affected components with one
complexity warning, zero errors and no skips. Authenticated Chromium on
mobocom-app:3000 saved a private design, tested inheritance and undo/redo,
and passed scoped axe on the tablet controls. Checked computed positioning
at 1440/1025/1024/768/767/390, including a zero bottom offset. Actual scroll
held a spotlight widget at 128 px, a stretched row's sidebar at 140 px and
a phone-only section at 80 px. Each released at its parent boundary.
Receipt var/studio-responsive-sticky-browser.json. Browser fixtures removed.
Bottom-edge geometry and other engines remain open.

Rollback by reverting the sticky change. Preserve revisions as older editors
can drop responsive overrides when resaving. No migration or public assignment.

## Manual slide transitions and navigation — 2026-12-28

The existing tabs block now has validated gap, duration, effect, step, loop and
pager options. Each entry can override the effect on becoming the first panel.
The deck owns its focus and keyboard state. The preview allows its position
buttons alongside its arrows. Only an explicit navigation animates a panel.
Both system and preview motion suppression cancel an active transition.

50 focused cases passed. Connected visual-studio and builder-history passed
before the last rendering changes. TypeScript, architecture, security and
diff checks passed. React Doctor reviewed five components with 13 advisories
and no errors or skips. Next dev reloaded the editor during warm-up. After
reselecting the widget, authenticated Chromium on mobocom-app:3000 verified
undo/redo, mode switch, persistence, frame controls, per-item animation,
motion suppression, finite boundaries and focus recovery on resize. Nested
card copy picked up a muted rule and failed contrast. Scoped its color and
opacity and reran the flow. Scoped axe passed on controls and both preview
sizes. No overflow at 1440/1024/768/767/390. Emulated touch covered RTL,
LTR, vertical scroll and opt-out. The temporary account and draft were
removed. No publishing or defaults changed. See var/studio-slide-effects-browser.json.
Physical devices and other engines remain open.

Rollback by reverting the slide controls. Old editors can drop these optional
fields on save. Preserve document revisions before editing with an older build.

## Responsive nested slides — 2026-12-28

The tabs registry accepts slidesD, slidesT, slidesM and swipe. Existing designs
show one item with manual navigation, now with directional touch enabled.
The inspector exposes the settings only for slides. Each edit is undoable.
A panel keeps its identity as the active index wraps. CSS selects how many
panels are visible using the 767 and 1024 layout breakpoints. Native controls,
forms, nested carousels and horizontal scroll regions keep their own gestures.
No global listener or autoplay was added.

Verified 49 builder and interactive cases, PostgreSQL visual-studio and
builder-history, container TypeScript, architecture, security and diff checks.
React Doctor reviewed three components with 12 warnings, no errors and no
skipped checks. Authenticated Chromium on mobocom-app:3000 saved a private
draft after switching presentations and exercising undo/redo. Verified the
visible order across wrap and counts 3/2/2/1/1 at 1440/1024/768/767/390 px,
a linked design, scoped axe and zero horizontal overflow. Chromium touch
emulation covered RTL, LTR, vertical movement and opt-out. Physical devices
and other browser engines still need verification. Removed the test records.
Revert the slice for previous single-panel behavior. Older editors can omit
the new optional settings on resave. No migration.

## Keyboard moves for entire groups and selections — 2026-12-28

Structure uses the existing layout tree. Alt + Shift + Up or Down moves the
immediate parent of a focused widget. Alt + Up or Down on checked blocks
moves selected runs one sibling per parent. A fully checked group travels
as one unit, including its descendant groups and responsive grid spans.
Protected descendants, stale IDs or a blocked run prevent the entire change.
The editor records one undo entry. Text input undo remains native. Buttons
offer the same moves and the grouped row describes both shortcuts.

Verified 17 tests in builder-layer-moves and builder-bulk, connected
visual-studio and builder-history, architecture, Docker TypeScript and diff.
React Doctor reviewed three components with 12 existing editor advisories
and zero errors. Independent review prompted the grouped row description.
Authenticated Chromium on mobocom-app:3000 verified focus, a partial group,
a whole group, atomic rejection across columns, keyboard undo and redo,
native search-field undo, autosaved draft, save and reload. The first run
hit a development reload. The final run waited for the canvas and isolated
the dev reload socket. After fixing number contrast, scoped axe and overflow
checks passed at 390 and 1440 px. Removed temporary records. Browser evidence
for protected slots and hardware screen readers is still open. Revert the
editor changes to remove these shortcuts. Saved documents keep their order.

## Archive, search and missing page defaults — 2026-12-28

The manager now spans 26 destinations. A shared archive requires both journal
and shop rights in addition to the manager guards. Theme writes and restores
also check published archive scope. Category-specific rules survive switching
and reset. The preview injects the edited template via ThemeFrame. Journal and
shop use their actual filtered listing routes. Search uses a fixed query with
search logging, history and requests disabled in the preview. The missing
page marker is emitted only on the real visitor route. No new storage or routes.

Checked 38 focused builder/archive cases, connected site-identity-homepages,
visual-studio, builder-history and search-editions. The last passed after adding
the existing migration's movie format to the isolated test database. Docker
TypeScript, architecture, security and diff checks passed. React Doctor reviewed
nine files with no skipped checks, zero errors and 18 advisories.
Authenticated Chromium on mobocom-app:3000 verified three new seeded drafts,
cancellation, all three owner previews and a shop-specific draft. Scoped axe
and width checks passed at 390 and 1440 px. Removed temporary records without
selecting any public defaults. Public shop, journal and search responded 200.
The public missing slug returned 404 with noindex and the order link, but the
clean-console assertion failed in both signed-in and anonymous Chromium.
The stack points to React Server DOM development flushComponentPerformance
measuring SectionPage with a negative timestamp. Production behavior unverified.
Revert this follow-up to restore previous manager and preview behavior. The
templates remain in the existing index. No data migration.

## Entry and member area defaults — 2026-12-28

The existing homepage manager now offers 23 destinations before permission
filtering. Six entry types, account and dashboard share the existing surface
templates. An exact entry rule wins if its document exists. Switching a default
retires only the prior global assignment. Complex or ambiguous global rules
require explicit repair in Theme Builder. The manager checks the revision,
scope, linked document and audit in the same transaction. Theme Builder and
history recheck the rights to modify the original and proposed surfaces.
A revision containing advanced code also requires the code permission.

Account and dashboard drafts start separately. Blank drafts honor the selected
preset. Guard the native content slot against repeated or nested insertion and
fall back when the frame would hide required content. Dashboard designs must
retain owner content on both phone and desktop. Archive, search and missing
page previews show content placement in the editable frame. Full owner samples
and published-route browser coverage remain open.

Verified 48 builder cases, connected site-identity-homepages, visual-studio,
builder-history and dashboard-service-ordering, container TypeScript, architecture
and security checks. React Doctor reviewed seven files with 12 warnings and
zero errors. Authenticated Chromium on mobocom-app:3000 checked all eight new
destinations, scoped visibility, draft creation, member previews, three placement
previews and cancellation. The manager had no scoped axe violations or overflow
at 390 and 1440 px. No default was changed. Fixtures removed.
Rollback by reverting the slice. Existing templates and documents remain in
their current stores and can be managed through Theme Builder.

## Reusable panels and component defaults — 2026-12-28

The existing tabs block now has three presentations, a localized group name
and up to ten entries. Each titled entry may select a reusable design, keep
localized fallback text and open initially. Only one initial choice survives
validation. The editor shares one template request, supports changing
presentation without rebuilding entries and lets native controls operate in
the preview. Links and form submission stay blocked there. Legacy entries
without presentation or template fields keep their text and open as tabs.

The builder-embeds domain owns entry parsing, links and eligibility. Use
the raw registry to exclude retired post designs, advanced code, components,
owner slots, cycles and incompatible descendants. Each path stops at three
levels. A 1,000-unit expansion limit counts documents and widgets including
repeated references before preload and render. An exhausted key falls back
to text. Visibility filtering is separate. Disabled content behind template
wrappers also falls back. Saving drafts, revisions, templates and transfers
rechecks references. Ordinary saving preserves a missing direct link for
fallback. Transfer still requires a complete safe graph. Tabs, accordions
and slides mount inactive bodies, so their data must be public.

Component instances use the existing registry and field parser. New
selections start with an empty value object. Only explicit fields are
saved. Every stored key remains local, even an empty value or one matching
the definition. Per-field and whole-instance reset remove keys and record
undo. Existing complete snapshots keep all choices until explicitly reset.
No library default, placement, published document or schema was changed.

Verification on mobocom-app port 3000 used 50 focused cases, PostgreSQL
visual-studio and builder-history, TypeScript, architecture and security.
The database scenario changes a definition under a stored private draft
and renders its updated inherited body with a pinned title and blank suffix.
It also rejects unsafe indirect tab references in drafts, saves and paste.
React Doctor reviewed five affected TSX files with no errors and 14
advisories covering ordinal keys, control labels, complexity, data loading
and locale formatting.

Authenticated Chromium saved a private design, changed presentations,
used undo/redo, repeated a template, switched tabs inside the iframe,
verified the selected starting entry, missing design text, RTL arrows,
Home/End, accordion focus and collapse, wrapping slide controls and touch
emulation. Scoped axe checks covered the inspector and 1440/390 previews.
A separate editor check used a synthetic picker response because the local
custom library was empty. Real draft writes, reload, legacy values, reset,
undo and the scoped component axe check passed. It did not exercise a live
library edit through the browser. Receipts in var/nested-tabs-browser.json
and var/component-defaults-browser.json. Both temporary accounts and drafts
were removed. Physical devices, other engines, swipe, simultaneous visible
slides, inline nested editing and a comparative benchmark remain open.
Revert the code batch to remove the controls. Legacy readers still have
the text fallback. Do not resave new entries through an old editor.

## Marker appearance and anchored details — 2026-12-28

Each existing hotspot row accepts an optional marker mode, site icon,
localized short labels and preferred detail side. The inspector uses the
36 BOX_ICONS and mirrors the marker on its placement canvases. The
validator preserves string coordinates and links, normalizes options only
for this widget, and keeps inactive valid labels/icons for future edits.
Text extraction includes the active short label. Unknown styles use the
existing numbered caption. Switching to a blank label shows a number.

Standalone ImagePoints uses one caption for the active item. On explicit
activation, a disclosure can float inside the picture. The layout helper
uses local CSS pixels, accounts for label width and edge clamping, and
tries available space on other sides. It returns to flow below 520px or
when space or observation support is insufficient. ResizeObserver tracks
the open panel, marker and picture. Keyboard activation focuses the
details. Escape or the close button returns focus. The existing safeHref
boundary and plain text remain in force. No new script, database or API.

45 tests, visual-studio PostgreSQL, container TypeScript, architecture,
security and diff checks passed. React Doctor reviewed six files with
three ordinal-key warnings and no errors. Compared 6,285 inputs against
mobocom-app with only generated tsconfig.json differing.

Authenticated Chromium on localhost:3000 saved a star icon and two-language
label, checked a second legacy instance and the unmodified number default,
and verified opposite edge flips at 1440. At 390 both panels moved below
the image with zero horizontal overflow. Resizing restored the anchor.
Enter, Tab to the existing link, Escape and focus return, touch emulation,
outside dismissal and four scoped axe checks passed. The first run lost
selection during dev reload. The completed run had no page errors.
Temporary account and draft removed. No public defaults changed.

Physical devices, other engines, remote icon uploads, dynamic values and
hover-triggered cards are outside this evidence. Reset to number and
caption or revert this slice. Previous clients ignore presentation fields.
See docs/specs/visual-site-studio/PRO_CAPABILITY_MATRIX.md for the workflow.

## Image point placement — 2026-12-28

The existing hotspots widget now has an inspector canvas and a larger
native dialog. Pick a point from the list even when pins overlap. Click
or tap to place it, drag, use arrows or Shift + arrow, or enter percentages.
Add, reorder and remove points without losing localized details or links.
A drag previews locally and writes once on release. The standard editor
history owns undo and redo. Missing images keep the manual controls usable.

Both canvases and the public view share the site's existing image address
policy, left/top percentage reader and 22px edge inset. Input accepts
Latin, Persian and Arabic digits and the decimal separator ٫. The same
24-row JSON field stores string coordinates. No schema, new route, new
privilege or change to a default design is involved.

43 focused tests, PostgreSQL visual-studio, TypeScript in mobocom-app,
architecture, security and diff checks passed. The PostgreSQL fixture
keeps the points example separate from the restricted AI proposal.
React Doctor reviewed six files with 11 warnings and no errors. One new
warning concerns ordinal keys on the stateless numbered markers. Others
cover existing labels, keys, data fetching and inspector complexity.
6,281 tracked runtime files compared with only generated tsconfig.json
differing. See the capability matrix for usage and open comparisons.

Authenticated Chromium on mobocom-app:3000 verified arrow and Shift
movement, drag to 40% / 65%, undo and redo for both, Escape and focus
return, adding a third point using touch emulation, and Persian decimal
input. Saved template data retained link and translated text. Standalone
preview switched details by click and keyboard and retained the expected
link target. No external link was followed. Pin centers remained within
0.02 percentage points at 1440, 820 and 390 for both CSS directions,
with 44px targets and zero horizontal overflow. Scoped axe found no
violations in the final inspector, dialog or rendered map. An earlier
hover contrast failure was corrected. Login and editor startup needed
retries during automatic Next development restarts. Fixtures were removed.

Other engines, physical devices, theme variations and different tooltip
or marker designs remain open. Roll back by reverting this slice. The
existing numeric item editor will continue reading saved point strings.

## Responsive motion — 2026-12-28

The existing AdvancedStyle contract accepts an optional timing object.
The same validator narrows device lists and per-effect values on write and
before rendering. Timing defaults and orphan options are omitted. No data
migration, new permission or new script field is involved. Motion recipes
replace timing with their own defaults. The timing reset keeps the effects.

Use Advanced → Motion timing after choosing an effect. Choose viewport or
load, separate entry / exit / depth ranges, signed horizontal or vertical
parallax, bounded repeat counts, hover duration and device filters.
The motion compiler supplies a time-based fallback and a scroll-aware
animation list. It composes overlapping loop and depth, scale or rotation
properties additively in supporting browsers. Sticky positioning, static
surfaces and author CSS retain their own rules. A shared pointer listener
tracks live media preference changes until the last instance unmounts.

The editor sends preview-only commands to its same-origin frame with the
page ID. Reduced motion removes generated motion selectors so an entrance
cannot stay hidden on its first keyframe. Replay restarts time-based tracks
without a page reload or a document write. OS motion preferences apply.
See docs/specs/visual-site-studio/PRO_CAPABILITY_MATRIX.md for usage and gaps.

### Motion checks and limits

48 focused tests in mobocom-app, TypeScript, PostgreSQL visual-studio and
builder-history, architecture and security invariants passed. React Doctor
checked six TSX files with no errors and 13 warnings in advanced-style.tsx
and editor.tsx about complexity, effects and async state. Source parity
covered 6,277 files with only the generated tsconfig.json differing.

Authenticated Chromium on mobocom-app:3000 saved a private template,
checked a reset, a 1,350 ms entrance with 80 ms delay, a 1,800 ms loop
with four repeats, horizontal parallax and exit windows. Desktop (1440)
and tablet (820) had motion. Mobile (390) remained visible with no
animation. All three had zero measured horizontal overflow. Both the
preview switch and OS preference removed motion. Replaying restarted the
entrance. The preview switch survived an explicit editor reload via
session storage in this tab. The final run produced no page exceptions or
scoped axe violations on the inspector timing and preview controls.
Earlier attempts encountered login timing, a Next dev server memory
restart and a lost toggle on reload. The final run included the reload
regression. Temporary accounts and templates were removed.

No live default changed. Reset timing to return to built-in values or
revert this slice to ignore the optional fields. Preserve the current
design revision before editing with an older client that drops them.
Other engines, physical devices and synchronized multi-layer choreography
remain open.

## Keyboard reordering and copy between pages — 2026-12-28

Structure supports Alt + Up and Alt + Down or two explicit buttons for
sibling sections, columns and blocks. Moves respect nested boundaries and
owner slots. Focus follows the layer. The localized status explains limits.

Copy a block, its parent group, a column, a section or all visual sections
from a saved page or synchronized personal draft. Paste at the selection or
append as a new section. Cloned layers get new IDs, nested groups remap to
their new parents, and one undo removes the edit. The destination keeps
its page chrome and code. Check links after pasting duplicate anchors.

POST on the existing page-builder route resolves references without
writing designs. Local storage holds only the source key, selection and
an account-bound change tag. Paste checks both page permissions, active
placement permissions, current source content and linked designs again.
Protected slots, dashboard parts and advanced scripts cannot travel.
Saving still uses the normal revision, permission and audit checks.
See docs/specs/visual-site-studio/PRO_CAPABILITY_MATRIX.md for the workflow.

### Checks and limits

19 focused tests, TypeScript in mobocom-app, architecture and security
checks passed. PostgreSQL visual-studio, builder-history and
site-identity-homepages passed. Coverage includes changes to linked
templates, denied placements, personal drafts and module-off behavior.
React Doctor reviewed four TSX files with no errors and 13 warnings about
complexity, effects and async state handling in the editor and transfer panel.

Authenticated Chromium on the existing mobocom-app:3000 used a temporary
pages-only editor and two unplaced drafts. Reordering preserved focus inside
a group. The browser copied that group from the personal draft, confirmed
two permission denials, pasted in the second design, checked the live grid,
undid and redid the edit, saved, then received 409 for the stale reference.
No page errors, horizontal panel overflow or scoped axe WCAG A/AA violations
at 1440 and 390 px. A first screenshot revealed the preview showing through
the mobile panel. The studio now uses the admin card token and switches
between the blocks and settings panels on narrow screens. The final run
verified the opaque background and switching. Fixtures were removed.

Only one copied selection is retained per browser on this installation.
Copy again when the selected content is no longer available. Cross-site
import, arbitrary multi-selection transfer and keyboard reparenting are
separate open scenarios. No migration or public defaults changed. Revert the
editor and read-only route together. Pasted layouts use existing documents and
can be undone before save or restored from their prior design revision.

## Personal drafts and version recovery — 2026-12-28

The editor, preview and publication checklist follow the authenticated
administrator's own design. Drafts carry the revision they started from.
A conflicting save or stale personal draft on reopen prompts a comparison of
sections, layout and code changes without printing executable content. Keep
the draft for review or open the saved design and undo that choice during the
session. Neither action publishes. Saving again still claims the reviewed
revision and checks current permissions.

Autosaves and cleanup compare the observed personal version. If a second
window changes the draft, a stale window pauses preview synchronization and
shows only the saved design. Pre-update draft clients without a token cannot
overwrite a versioned draft. Unattributed drafts remain in place and require
settings permission in addition to page access for recovery. A dismissal
applies only to the reviewer. Page and template removal include the exact
draft namespace. Package ownership scanning still sees referenced components.

### Evidence

PostgreSQL visual-studio, builder-history, page-lifecycle and package-command
passed, including a deliberately empty design, cross-editor isolation, stale
writes and deletes, single and bulk page cleanup with a neighboring key,
component ownership and audit rollback. Full TypeScript in mobocom-app and
architecture checks passed. The host's older Prisma client gave three unrelated
catalog diagnostics in CMS. The matching client in the container passed.

Authenticated Chromium on port 3000 used two temporary administrators and
one unplaced template. It checked independent drafts, two conflicting saves,
recovery on reload, opening the colleague's saved design, undo, retaining
local work, and requiring explicit save. The comparison panel had no scoped
axe WCAG A/AA violations or horizontal overflow at 1440 and 390 px.
The authenticated browser also held back the initial server response until
after a private edit. The fresh grid appeared in the iframe. A separate
same-account write survived the stale window's autosave and manual save,
and that window showed only the committed design. No uncaught page errors.
The intercepted response generated development HMR WebSocket warnings.
A second run delayed a frame script instead of intercepting the HTML. All
checks passed again with no browser warnings or page errors. Both fixtures
were removed. No public defaults changed. React Doctor scanned
11 TSX files across both commits with zero errors and 19 warnings about
complexity, effects, fetch handling and labels.

### Limits and rollback

There is no automatic field merge, offline persistence or parallel preview
per tab. A user with a conflicting tab can review the other draft once local
changes are safe. No migration. Before reverting, resolve or retain personal
drafts. Older releases read only the original shared keys and cannot see
personal versions. Keep the new rows intact for a forward upgrade.

## Nested responsive layouts and multi-select editing — 2026-12-28

A column or group can now use a responsive grid. Set widths separately on
desktop, tablet and phone, span rows and columns, and combine stacked, row and
grid groups. The Editorial grid starter includes two live journal stories.
Multi-select in Layers groups, aligns, pastes advanced styles, duplicates or
moves blocks in one undo step. Keyboard selection and filtering work together.

The existing column still owns its widgets. Group references stay local to it.
The normalizer limits nesting to three levels, removes empty groups and
rejects invalid ancestry. Moving blocks keeps reading order. Protected owner
content stays outside batch actions. The editor and public renderer share the
layout component. No new dependency or database migration.

### Verification

- 55 focused tests passed, including a no-op drop preserving group membership
  and dissolving an outer group preserving an inner grid span.
- Full TypeScript and architecture checks passed. React Doctor scanned eight
  changed TSX files with zero errors and 19 warnings about complexity, effects,
  fetch handling and form labels in the editor and inspector.
- PostgreSQL passed visual-studio, builder-history and site-identity-homepages
  on an isolated fixture. The checks include preserving nested designs and
  rejecting script writes from a pages-only editor in drafts and saved designs.
- Authenticated Chromium on the existing mobocom-app at port 3000 exercised a
  temporary draft. Selected two blocks, aligned, grouped, duplicated, undid
  duplication, edited nested layout and appearance, selected through preview,
  saved and reopened the private preview. The outer grid rendered 4, 2 and 1
  columns at 1440, 820 and 390 px. The first block spanned 3, 1 and 1 tracks.
  No horizontal overflow or page errors. Scoped axe WCAG A/AA checks found
  no violations in the tested controls and previews. The fixture was removed.
  No owner placement or public default changed.

### Limits and rollback

The browser run covered a private draft. Public placements, all routes, touch
editing and the full add-on comparison remain open. The capability matrix in
docs/specs/visual-site-studio tracks the remaining scenarios. Restore earlier
design revisions or dissolve groups and switch grids to stacks before reverting
to an older editor that would discard layout metadata on save.

## Reusable listing cards and server paging — 2026-12-28

The existing live journal and shop blocks accept a saved single section or a
bundled text or image card. Add a visible dynamic title and up to nine more
noninteractive elements across at most three columns. The owner supplies the
destination and public data. A second design can feature the first result or
repeat across pages. Columns, spacing and alternate widths are independent of
the source query. Failed covers collapse without a broken-image placeholder.

Server mode carries bounded per-grid page, public title search and category
selection on the same route. Source, policy, skip, ordering, page size and
template selection remain in the document and owning server modules. The proxy
replaces untrusted grid headers and excludes variants from shared page caching.
Native filters still choose native archive behavior. Original local grids remain
the default. See the [matrix](../../specs/visual-site-studio/PRO_CAPABILITY_MATRIX.md)
for layout limits, search bounds and incomplete capabilities.

The 48 scoped builder tests passed. PostgreSQL visual-studio covered 17 matching
rows per source plus restricted, inactive, draft and nonfeatured items, stable
page boundaries, offsets, exclusions, case-insensitive and literal wildcard
search, unavailable categories and a disabled store. The builder-history and site-identity-homepages suites also passed. TypeScript and architecture
checks passed. React Doctor reviewed 12 changed TSX files with zero errors and
15 warnings, including component complexity and form handling.

In authenticated Chromium on mobocom-app:3000 a temporary draft was edited
and saved with both card designs. The preview showed independent journal grids,
independent shop paging, three product cards, the fallback when a template is missing, filtered empty
results, reset and category selection. The first-item highlight did not repeat
on page two. The request URL won over a conflicting incoming grid header and
the preview response was no-store. Scoped axe checks found no WCAG A/AA
violations or horizontal overflow at 1440, 820 and 390 pixels. The fixture
was removed. An earlier development run logged a hydration warning that did
not recur in the final check. No public defaults changed.

To roll back, restore the previous designs or clear card selections and choose
Local before reverting. No migration. Published custom placements, draft
concurrency across editors and all external add-on families still need evidence.

## Interactive design and editor tools — 2026-12-28

The [capability matrix](../../specs/visual-site-studio/PRO_CAPABILITY_MATRIX.md)
tracks the broader professional builder objective. This batch extends the same
document, templates, kit, data owners and popup campaigns.

- Open the editor's tools for layer search, selected-layer actions and five
  named browser-session styles. Alt+Shift with F, C, V or D finds layers,
  copies or pastes advanced style, or duplicates the selection.
- Interactive design adds image points, a filterable photo collection with a
  keyboard lightbox, switches between linked templates, modal/side/bottom
  panels, heading navigation, reading progress, sharing and back-to-top.
  Two full-page and three section starters use the new controls.
- Conditions use device-local time converted to UTC, locale and explicit module
  state. They run before collecting feed queries. Protected native slots survive
  unavailable parents and keep unrelated siblings filtered. Publication lint
  conservatively checks all scheduled content. Display rules are presentation.
- Blog and store grids preserve public selection. Enable sorting, skip, featured
  selection, pagination and category/search controls per block. In-browser
  filtering and paging apply to the bounded list, up to 12 items.
- Configure a popup under /admin/popups. Scroll accepts 5–95%, pointer exit
  requires a fine pointer, and a click target is an exact local hash such as
  #mc-popup-offer. Set that value as a button link. The existing JSON field
  stores the trigger. Old clients receive only page-load messages. The current
  client confirms the campaign face, revision, path and eligibility before
  display. Ordinary edits do not reset guest frequency.

Checks on the existing mobocom-app port 3000 and isolated PostgreSQL passed.
The 46 focused builder tests cover styles, document round-trips, clipboard,
visibility, linked content and templates. PostgreSQL suites visual-studio,
builder-history, site-identity-homepages and site-popups cover public selection,
stale edits, member frequency claims, roles, restore and direct popup writes.
TypeScript, architecture and whitespace checks passed. React Doctor examined
16 TSX files with zero errors and 38 warnings including complexity, effects,
labels and keys. No production release or migration.

Authenticated Chromium used temporary staff and a draft. It tested popup trigger
settings without publishing, layer navigation, duplication and persistence.
An authenticated document save populated the widget fixture. Preview exercised
gallery filtering, lightbox Escape, hotspot selection, panel focus restoration,
template switching, language exclusion, live search and pagination.
Responsive heights were checked at 390, 767, 768, 820, 1024, 1025 and 1440.
Scoped axe on the interaction controls and defaults panel passed at 390 and 1440.
On the home route the popup list and claim responses were intercepted so no real
campaign counts changed. Click, exit, scroll and automatic fallback after a
denied stale candidate displayed and dismissed correctly.

Rollback by pausing event-driven popups and restoring earlier designs using
these widgets before reverting the code. Older editors cannot safely resave
new widget types. No claims of add-on parity or comparative benchmarks.

## Destination defaults and quick styles — 2026-12-28

Open `/admin/design-studio` → `/admin/homepage` (optional `?destination=music`).
Choose a blank draft, copy an assigned design, or use a specialist starter.
Edit, save and preview, then confirm publication. Restore the native view or
select an earlier version without deleting it. Direct edits to a published
document still affect the live view.

Home, journal, shop, music, cinema, games, software, forum and VIP use their
existing landing resolvers. Feed, people, businesses, prompts, celebrities and
studios support explicit frames on unfiltered URLs. Place one “Current owner
content” widget to move the native content. Without a unique slot it follows
the design. The existing homepage PUT accepts an optional destination, defaulting
to home. The same revisioned theme index and strict audit own selection.
Destination permissions also govern changes to existing placements, deletion,
active saves and history. Studio exposes archive, search and 404 starters.
Block and template search accepts Persian and English. Four surfaces and four
motion choices can be applied independently.

On mobocom-app port 3000 authenticated Chromium navigated from Studio through
feed and music, created a disposable draft, searched for heading, saved Persian
text with glass and reveal and verified it in preview. At 390 and 1440 widths
the defaults panel had zero overflow and zero scoped axe WCAG A/AA findings.
Temporary staff and draft were removed. Immediate preview navigation once logged
a React mount warning. It did not recur after save settled. No uncaught page errors.
The owner’s default was left unchanged. Publication, reversal, effective
permissions, native slot/fallback and module disable ran on disposable PostgreSQL
via `node scripts/run-pg-checks.cjs site-identity-homepages visual-studio`.
Frame checks inspect slot inputs with a substitute renderer. Public visual
coverage does not include every destination.

TypeScript, architecture and 39 builder/looks tests passed. React Doctor completed
all 16 affected TSX files with zero errors and 19 warnings including complexity,
effect fetching and a button type. No full release build or deployment.
Restore native destinations before reverting. No schema migration or WordPress runtime.

## MoboCom Unified parent theme — 2026-12-11

The generated Unified theme catalog offers `mobocom-unified` from Site Studio. The owner's document (9).html provides the header, homepage and footer layouts. The theme follows the current data owners, settings and child palettes. [Usage and verification](../../specs/section-theme-assignments/MOBOCOM_UNIFIED.md).

## PR369 check repair after the owner's main merge

Owner requested repair of failed Checks on head `6490d420` (main `d7d4a23a`
was merged by the owner). Hosted run42352662805 had a successful production
build; `npm run check` stopped at translation audit and PostgreSQL had six failures.

- Rename six local `t` arrow bindings to tool/template/tag through their actual
  Babel bindings. The translation auditor no longer mistakes local properties
  for dictionary keys. No dictionary allowlist/suppression, JSX copy, layout,
  permission or application behavior changed.
- CI provisions `mobocom_ci_test` consistently in service, health check and URL.
  The four disposable-database guards stay intact. Mini App assertions inspect
  their own namespaced live/draft/future/group fixtures while allowing valid
  first-deploy seeded content. Cinema/music/billing tests use the existing common
  source loader, including relative owner imports. The example-install fixture
  includes the real knowledge generator and integrity-checked shipped bundle.
- Existing permission inventory explicitly accounts for the generated read-only
  knowledge reference and the Magazine-only builder target selector, with a
  mapping assertion. Brand/avatar tests follow the extracted AccountShell and
  also assert that the actual dashboard layout mounts it. Article checks retain
  canonical style and retired-layout protections while accepting the explicitly
  requested generation1 layouts. No runtime access or privacy assertion was removed.
- Local UID1000/no dotenv: all six originally failing PostgreSQL suites passed
  against a separately migrated and seeded174-migration database. One complete
  check exposed seven later unit failures; those seven alone passed after the
  fixture/owner corrections, alongside the941 already passing cases (948 total).
  Remaining connected53, backup4, billing13 and TypeScript steps passed; successful
  steps were not repeated. Architecture/source/schema/money/security/audit/i18n
  gates passed. Doctor0 errors/four existing warnings; offline Zizmor0 reported
  findings with its two existing suppressions. No new browser run was needed for
  binding-only renames; the original feature browser evidence below remains scoped.

The repair changes CI/test compatibility and local variable names. No new schema,
dependency, production deployment, provider call or feature redesign. Hosted
checks for the repair commit are recorded in the local workstate after pushing.

Branch `feat/visual-site-studio-2026-11-07`, independently based on owner-merged
PR367/main `6e6f58b9`; no dependency on the separate AI engineering PR368.
[Scenario](../../specs/visual-site-studio/SPEC.md),
[operator guide](../../VISUAL-STUDIO-FA.md).

## Existing owners extended

Site owns BuilderDoc v2, BuilderRenderer, ThemeIndex, the global kit, reusable
templates, live feeds and ContentRevision. No new editor engine, settings store,
identity, package dependency or migration. `/admin/design-studio` joins the
existing page-builder manifest/nav and links the original theme conditions,
individual content targets and fullscreen editor. Existing style/effect controls
remain bounded and optional. Fixed preview viewports (1440/820/390) fit by zoom.

`surface` joins the existing theme metadata/index for movie, series, track, album,
game, software, member home and account body frame. Surface is immutable when
editing metadata. Closed current-entry fields and dashboard-part enums cannot
query arbitrary data. Exact entry rules beat general rules; account/member home
only allow the general rule. Specialist owners mount the presentation adapter
after their own gates and supply the real content/actions; missing content slots
fall back to the owner content. AccountShell retains authentication/navigation;
the shared account frame wraps the original route body. Member-home composition
extracts marked React nodes from the original overview owner, which still fetches
only `/api/my/overview` for its current member. No user snapshots in templates.

The latest owner request explicitly restores new article-template authoring.
New single-post templates carry generation1; legacy records cannot gain that
marker through metadata PATCH and remain inactive. Saving a direct post design
explicitly marks it designVersion1. Empty designs fall back to the normal style.
The canonical article/page block document, money rows and private media are
untouched. Existing URLs/default public designs remain until explicit selection,
publication or direct-entry save.

Live-preview draft writes are serialized in the client. Same-origin/window/page
messages refresh the dynamic server tree without navigating the frame. A pending
refresh survives late bridge readiness, including fast edits during hydration.
Drafts remain shared per page as before; this is not actor-private collaboration.
GET returns a revision from the same stored row as its document. The editor sends
that revision on save; exact Setting-value claims reject concurrent overwrites.
Document/history/strict audit commit atomically. A successful save clears only
the exact matching draft. Older clients can still omit the optional revision.
Template metadata edits send expectedUpdatedAt and return409 on stale edits.

Optional AI purpose `builder` inherits the Admin route and supports the existing
personal Admin context. Only instruction and a schema example are sent; current
page/member content is not automatically included. The endpoint uses canonical
permissions, Origin policy, module gates and strict8/10-minute rate limits. At
most8 sections/48 allowlisted widgets, canonical parsing and sanitization; no
generated executable code. Proposal audit has no document/publication write.
Applying a proposal changes local undoable state only and rejects stale bases.

## Scope and rollback

This is the native MoboCom visual/theme system, not WordPress/Elementor addon
compatibility or parity with every external widget. Account forms/auth/payment
internals remain owner components. No arbitrary private data/expression binding,
server code, executable theme installation or autonomous AI publishing.
Provider output quality/quota is not established by local synthetic responses.

Unpublish a template or disable page-builder to restore defaults while retaining
stored designs; existing document history restores earlier designs. Direct post
designs take precedence over chosen/global templates until their sections are
cleared and saved. Code downgrade should retain Settings/history; these changes
need no database rollback. No production build/release/deploy or real provider
account is part of this feature PR. Owner merges and deploys.

## Evidence

Focused builder35 units, full TypeScript, native visual-studio PostgreSQL,
existing builder-history and editor-groups-experts checks passed. The native
suite covers concurrent revision claims, strict audit rollback/history, newer
draft preservation, legacy/new post behavior, surface conditions/duplication,
module-off and exact permissions/Origin/proposal-only AI. It is registered in
`run-pg-checks.cjs` and runs as UID1000 without dotenv. The owned database applied
all173 migrations from empty. Final browser/scanner/fault receipts are recorded
below after completion; no pending assertion is a pass.

### Final local receipts

- Builder35 cases;69 AI/editor/picker cases;122 content/import/paywall cases.
  Two static assertions were redirected to their unchanged detail-view owners
  and the failing assertions alone passed afterward.
- Native PostgreSQL visual-studio, existing builder-history and
  editor-groups-experts passed as UID1000/no dotenv. Exact public media sample
  returns only identity fields and rejects wrong kind, draft and private audience.
  Deliberate removal of revision checking and broadening the AI permission to
  cms.pages were both detected; exact original source restored and passed.
- Actual Edge: hub creates private dashboard draft; live editing preserves frame
  window/scroll; selection/undo/redo/save/reload and1440/820/390 viewports; one
  synthetic AI proposal changes only local state. AI endpoint itself was tested
  through real identity/permission/database/audit owners with only model transport
  doubled; no real provider account/quota/quality claim.
- Published dashboard/account frame: two separate current members each saw only
  their own overview/name and retained wallet content. Specific post template
  retained canonical body; unpublish restored default. Specific movie kept owner
  body and did not affect series. Independent header/footer and specific product
  condition rendered around real owner content. Purchase/payment was not executed.
- Four loaded light/dark1440/390 hub views have scoped axe0 and no horizontal
  overflow; loaded editor scope axe0 after correcting the unsaved-marker contrast.
  Editor1440/390, public movie/product, member views and final private template
  banner were observed. [Review images](../../specs/visual-site-studio/evidence/).
- Full generated-route TypeScript, source/import, architecture, extension manifest,
  schema parity, migration manifest, security/audit gates passed. No schema change.
  React Doctor0 errors/104 reviewed warnings (existing owner complexity/index keys,
  private same-origin preview iframe, control labels, dynamic anchors and async
  patterns); no blanket suppressions. Semgrep local rules found16 unchanged
  test source-loader/evaluation fixtures and one unchanged regex-fixture parser
  warning in editor.test (Node/TypeScript checks pass), no runtime findings;
  redacted Gitleaks0. Source graph refreshed offline with zero semantic tokens.
- Browser verification initially caught a lost refresh before bridge hydration;
  pending refresh/ready handshake fixes it. The task dev process also exceeded
  its disposable memory limit after hot rebuild; restarting only that process
  with6GiB container allowance completed verification. Original local app and
  PostgreSQL were preserved. These are development-preview observations, not
  production performance or full release-build evidence.

Final source hashes/cleanup receipt are kept in the ignored local
`.mobocom/visual-studio` task evidence. No production/release/hosted workflow.

## Business Experiences section theme — 2026-12-04

Site Studio uses the existing theme catalog and SiteConfig transaction. The
site-wide Unified selection remains the regular fallback. The bundled
`businesses-editorial` design is eligible for the Business Experiences content
scope. The header, section bar, footer and other routes stay outside that
scope. The preview loads the real directory in a separate Studio frame and
applies the selected bundled ID to that frame. Publishing and restore remain
the actions that change Settings.

The Studio PUT preserves the assignment for older requests that omit it or
return the same value without a revision. A changed assignment requires the
current revision and existing `settings.manage` and Origin checks. An empty
map is explicit inheritance. History preserves the assignment and older
snapshots can restore inheritance. Module disable preserves the assignment
while the existing route and feature guards apply. Studio, package activation
and Solution Pack provisioning reject the Section ID as a Unified choice.

Fresh PostgreSQL passed `configuration-history`, `solution-packs-v2`,
`owner-settings-history`, `package-crud`, `package-command`,
`package-integrity`, and `business-trust`. The expanded cases verify
permission and Origin denials, stale revisions, legacy and pass-through
writes, explicit inheritance, restore, and a reserved package ID. The 39 Site
and Package unit tests passed. The final production build completed in 308.4
seconds with TypeScript and runtime trace validation. Source, architecture,
security and audit checks passed. React Doctor reported zero errors and nine
advisories across five files. It flagged the narrow same-origin preview sandbox
because it allows scripts and same-origin access for draft messaging.

Chromium verified the Studio draft and public directory at 390 px dark and
1440 px light. Scoped axe and overflow checks passed. The profile and member
activity pages also passed scoped axe and overflow at 390 px dark. Computed
tokens for the home and four dashboards matched before and after the
assignment at both sizes. A public header and footer signature check also
passed. Browser runs exercised publication, unchanged-value legacy writes,
unassigning the section, module disable and re-enable, and both directions
of history restore. The final PostgreSQL receipt showed inheritance restored,
four publication revisions containing the assignment and seven restore audits
across the executed acceptance runs. Local screenshots are under
`var/platform-phase-0/section-theme-after`.

The next dependency is Core-owned recovery. The existing sign-in page
inherits the root theme and global styles, while a standalone route handler
can render outside that layout. Keep password, one-time code and provider
eligibility in the current Identity runtime, and recovery writes in the
existing guarded Site Settings transaction. Test recovery from broken global
styles as well as a missing or incompatible theme. Dashboard theme
assignments follow that recovery path.

[Assignment scenario and rollback](../../specs/section-theme-assignments/SPEC.md)

## Core appearance recovery — 2026-12-05

`/admin/recovery` renders as a Core document with local styles. The exact
recovery continuation uses the existing sign-in form, login methods, profile
completion and MFA through the normal Identity owner. The root short-circuits
before site metadata, package loads and configured CSS for this document. The
proxy strips the client-supplied mode header and supplies it for the supported
recovery entry points. Google and Telegram returns keep their existing proofs
and become sessions through NextAuth.

Admins with `settings.manage` can reset Unified and Section choices together
or clear active site custom CSS separately. The existing Site Settings
transaction claims the current revision, checks authority, writes history and
audit, and invalidates cache. The older CSS can be restored from Site History.
A signed-in account without the required permission can open the canonical
sign-out flow and return to recovery sign-in.
The existing maintenance policy and package activation owners also apply.

The connected history and owner suites passed against an isolated database
with all 294 migrations. The recovery test covers the exact fields, current
authority, Origin, stale and missing revisions, transaction rollback if audit
fails, and restoring CSS from history. Seventy-seven scoped Identity, Site and
Package unit cases passed. The first Chromium run exercised real local
password and MFA, keyboard recovery, and a return to the ordinary Studio after
the fixture's CSS hid the body. Screenshots and axe identified low contrast on
the initial Core sign-in. The final Core palette supplies explicit text and
accent tokens. The 269.8-second production build passed TypeScript and checked
1043 runtime trace manifests. The final Chromium run passed scoped axe and
overflow checks at 390 and 1440 px, a 4.5:1 heading contrast check, canonical
password sign-in, a rejected TOTP and accepted one-time backup code, and
keyboard reset of each appearance setting. A member received 403. An injected
request header on regular sign-in had no effect. Synthetic Google and Telegram
failure returns discarded their initial proof data from the address and
offered the Core sign-in retry. This evidence covers local continuation and
rejection. Live provider sign-in success remains unverified.

The post-browser PostgreSQL receipt showed the default design, no custom CSS,
17 Studio revisions and 10 Site Settings write audits across the repeated
recovery runs, with the temporary factor removed. React Doctor reported zero
errors and 13 advisories across five authentication/layout files. Source,
architecture, security, audit and locale checks passed. Browser captures are
under `var/platform-phase-0/theme-recovery-after`.

The final build also passed the Business Experiences assignment browser
scenario, the 65 translation observations and eight article views.

[Recovery flow and acceptance](../../specs/section-theme-assignments/RECOVERY.md)

## Account dashboard section theme — 2026-12-05

The Themes tab assigns the bundled `account-indigo` design (نیلی حساب) to
`/dashboard`. It keeps each target's draft and published selections in the
existing SiteConfig assignment map. The Admin Site API also serves eligible
theme choices by target. The legacy flat choices list still serves Businesses.
Publishing uses the existing settings permission, Origin check, revision
claim and history transaction.

`SectionThemeScope` applies semantic color tokens around the Account shell,
including its navigation and mobile drawer, and around the established
Businesses content boundary. A same-origin Studio frame can preview the
current draft in the actual signed-in Account layout. The frame checks the
parent, target and bundled theme eligibility. The Account Builder template
stays inside the shell and continues to control its own content.

- Chromium at 390 and 1440 px in both appearances loaded the populated
  Account overview and Collections route. It compared HTML and shell tokens,
  opened the mobile menu by keyboard, verified Escape focus return, and
  exercised signed-out redirect, draft preview, publishing, unassignment,
  history restore and the standalone default-theme reset. A published Builder
  surface rendered inside the themed account in the same run.
- Home, Businesses, Cloud, Pay and Admin had matching document and surface
  signatures before and after the Account assignment in the mobile-dark and
  desktop-light reference cases. Businesses retained its own assigned theme.
  Scoped axe at all four Account combinations and both Studio previews found
  zero WCAG A/AA violations. The screenshots show the loaded dashboard.
  Local screenshots and the receipt are under
  `var/platform-phase-0/account-theme-after`.
- Four suites ran as UID 1000 against a separate PostgreSQL database with all
  294 migrations. Configuration history covered both targets, omitted maps,
  unchanged retired IDs, invalid target assignments, stale writes and
  Account-only recovery. Owner settings history, Solution Packs v2 and Visual
  Studio also passed. The Site, Account Security and Packages unit suites
  passed 77 cases. The final production build completed in 321 seconds with
  1,043 runtime manifests verified. Source, architecture, security, audit,
  localization and the independent source review passed. React Doctor
  reported zero errors and five warnings in the Studio code and iframe
  pattern. The browser comparison used the repository's SDS tokens and
  the local reference views.
- The prior Businesses Studio and Core appearance recovery browser suites
  also passed on the final build.

Rollback one target by selecting site inheritance for Account and publishing.
The Businesses selection stays in place. The standalone Core recovery action
resets all theme assignments together. Cloud, Pay and Admin remain separate
targets for later implementation. Cloud starts at its existing guarded
workspace layout and uses its own menu and token consumers.

[Assignment scenario](../../specs/section-theme-assignments/SPEC.md) ·
[Cloud workspace ownership](CLOUD_WORKSPACE.md)

## Cloud dashboard section theme — 2026-12-05

Site Studio assigns `cloud-harbor` (بندر ابری) to `/cloud/dashboard` through
the current revisioned settings and history. The Hosting module switch
controls preview availability. The preview uses the same workspace guard and
account as the ordinary panel. The separate scope around `CloudShell` provides
the palette for navigation, the mobile dialog, the overview and service
pages. Public Cloud routes and the refusal page keep their existing styling.

- Chromium at 390 and 1440 px in both appearances loaded a synthetic active
  service on the overview and opened its detail. The mobile dialog opened
  from the keyboard, inherited the assigned palette and returned focus on
  Escape. Axe found zero scoped WCAG A/AA violations across eight Cloud
  overview and detail views and two Cloud Studio panels.
- The browser applied a draft in Studio, published it, switched Hosting off
  and on, unassigned the Cloud theme and restored that revision. Account and
  Businesses kept their selections. Document and surface tokens for public
  Cloud, Account, Businesses, Pay and Admin matched in both reference cases.
- Guest preview redirected to Login. The restricted member saw the group
  refusal document and no themed workspace, and the workspace API returned
  403. The refusal document returned HTTP 200 through the local Next rewrite.
  The local TLS bridge forwarded the backend's plaintext scheme for that
  scenario. Another account could not view the fixture service. Hosting-off
  returned 404 for the workspace and disabled Studio's preview button.
- Five suites passed as UID 1000 on disposable PostgreSQL databases with
  294 migrations each. Configuration history, owner settings history, Solution
  Packs v2, Cloud workspace and Cloud navigation ran. The Cloud navigation
  migration suite used its own required database prefix. The 77 unit tests,
  production build with 1,043 runtime manifests, source, architecture, audit,
  security and localization checks passed. React Doctor reported one Studio
  iframe warning. A separate source review covered the guard and CSS scope.
- The prior Account, Businesses and Core appearance recovery browser suites
  also passed on this build.

The screenshots show real fixture data and the site's checked-in visual
tokens. The local browser receipt and screenshots are in
`var/platform-phase-0/cloud-theme-after`. To roll back, choose site inheritance
for Cloud and publish. The independent Core recovery action can reset all
assignments. Pay and Admin remain separate targets.

## Pay merchant dashboard section theme — 2026-12-05

Site Studio assigns `pay-merchant-lapis` (لاجوردی پی) through the same
revisioned settings and history. The theme wraps `MerchantShell` only after
the module and active-merchant checks succeed. The preview loads through
those same checks and allows visual inspection with user interaction
disabled. The public checkout continues to use the terminal's branding.

The final production build checked 1,043 runtime manifests. Chromium checked
the overview and terminal listing at 390 and 1440 px in both appearances.
It covered keyboard use and focus return in the mobile menu, previews with
and without merchant access, publication, module off/on, unassignment,
history restore, and the original guest, pending and suspended views.
The merchant API denied unauthorized reads and isolated the fixture from a
second active merchant. The public checkout and five other surfaces had
matching document and surface styles across the two reference cases.
Scoped axe reported zero violations in eight Pay views and two Studio panels.
React Doctor reported one Studio iframe warning. A separate source review
checked the guard, scope and preview behavior.
The previously verified Cloud, Account, Businesses and Core recovery browser
suites also passed on this build.
Local screenshots and receipts are under `var/platform-phase-0/pay-theme-after`.

Rollback by selecting site inheritance for Pay and publishing. The other
assignments stay set. The Core recovery action resets all theme assignments.
[Payment checks](MOBOCOM_PAY.md#pay-merchant-appearance--2026-12-05)

## Admin dashboard section theme — 2026-12-05

Site Studio assigns `admin-graphite` (گرافیت مدیریت). Semantic tokens apply
to the existing Admin shell after the session and role gate. The loaded
document supplies the appearance, including when there is no preference
cookie. Preview opens the authorized Admin overview with user interaction
disabled, and the original settings permission and history control
publication. The Core recovery document and its sign-in continuation have
their own styles.

- Chromium tested 390 and 1440 px in both appearances for the full owner and
  for staff with `settings.manage`. The tools directory kept the same set of
  links for each role after publication. Magazine staff saw their content
  links and received 403 from Site Settings and Core recovery. Guests returned
  to Login and members to Account. The Admin shell mounted after client
  session resolution and used the loaded document's theme on first render.
- Both Studio previews used the intended scope, accepted no pointer input
  and issued no API mutation. The browser exercised publishing, history
  restore, returning only Admin to inheritance, and resetting all choices
  from Core. The mobile drawer responded to the keyboard and returned focus
  on Escape. Shared document and four other assigned surfaces had matching
  tokens in two reference cases. Scoped axe found zero issues across eight
  tested tools directories and both Studio previews.
- The final production build checked 1,043 runtime manifests. Configuration
  history, owner settings history, Solution Packs v2 and Visual Studio ran
  as UID 1000 against disposable PostgreSQL with 294 migrations. Nine unit
  suites passed, including a CSS scope assertion and the Updater refresh
  test after preserving real file reads in its filesystem mock. Source,
  architecture, security, audit and localization passed. React Doctor
  reported seven advisories in existing Admin and Studio patterns.
- The prior Account, Cloud and Businesses checks also passed. The Core
  recovery suite signed in with password and a backup code while an Admin
  assignment and synthetic CSS hiding the document were active. The
  settings audit recorded the reset and separate CSS removal, and the
  disposable MFA enrollment was removed.

Local Chromium evidence is in `var/platform-phase-0/admin-theme-after`.
To roll back Admin alone, choose site inheritance and publish. To reset all
assignments, use Core recovery. The dashboard theme assignments are in
place. Additional public modules and installable Section themes remain open.

## Journal section theme — 2026-12-05

Site Studio assigns `journal-amber` (کهربای مجله). Both public route owners
apply the palette to their main content after the Journal module guard.
The Liona listing consumes scoped editorial tokens. The reader inherits
semantic tokens and serves its selected Builder template and article
styles as before. Shared header, footer and section navigation keep the
Unified palette. The selection is optional and uses the same revision,
publication, history and recovery contract.

- Chromium covered 18 landing, archive and article cases before and after the
  assignment. The cases include Persian in dark and light at 390 and 1440 px,
  and English at 390 px dark and 1440 px light in the legacy bilingual
  configuration. Both Studio preview sizes passed. The archive search button
  exceeded 4.5:1 contrast, and the scoped axe checks reported zero violations.
- Search passed through the real archive form. Approval visibility, the
  guest-comment denial, and a published single-article Builder template were
  checked against the fixture. The module switch withdrew the route and the
  comments API, disabled Studio preview and retained the saved assignment.
  The archive heading matched its pre-assignment PNG byte for byte after
  unassignment. History restored the Journal selection.
- Shared header and footer styles matched on all 18 cases. Twelve control
  observations on Home, Businesses and the four dashboards had matching
  tokens. A source review identified the need for a separate CTA foreground,
  which the scoped CSS now reads from the theme's on-accent token.
- The production build passed with 1,043 runtime manifests. Seven connected
  suites passed as UID 1000 against disposable PostgreSQL with 294 migrations.
  These covered configuration and owner history, Solution Packs v2, Visual
  Studio, Journal pagination, notification intents and comment notifications.
  Seven focused unit suites and the source, architecture, security, audit and
  locale gates passed. React Doctor reported nine warnings in the existing
  Journal owners and Studio iframe pattern.
- A separate Persian-only runtime run confirmed the legacy Page/Post reader,
  metadata and API fields. The Core recovery browser suite also passed on
  the same build.

Screenshots and the receipt are under `var/platform-phase-0/journal-theme-after`.
To roll back, select site inheritance for Magazine and publish. Other
assignments stay set. Additional public modules and installation or purchase
of Section themes remain open.

## Music section theme — 2026-12-05

Site Studio assigns `music-jade` (یشم موزیک) through the existing versioned
section settings. The Music content in `MediaShell` and the placed Music
page in `ThemePageView` share its semantic palette. The site header, footer,
section bar and persistent audio player keep their Unified styling. The
Builder retains each document's chosen sections and layout. Its dark hero
intro uses the document's readable foreground even in light site mode.

- Chromium compared 24 populated landing, browse, track and album cases in
  each of site inheritance and the Jade assignment. Persian ran in light and
  dark at 390 and 1,440 px. The legacy bilingual runtime also covered English
  at 390 px dark and 1,440 px light. The reviewed screenshots confirm the
  desktop title wraps in two balanced lines and the Builder intro is readable.
  The scoped axe runs reported zero violations on these cases and on the
  artist, private playlist, Builder and Studio views.
- Both Studio preview sizes showed the draft before publication. Search went
  through the real Music form. The local audio file started through the real
  media endpoint and kept playing on navigation from a track to its album.
  Shared chrome styles matched across the matrix. The populated Cinema
  control and persistent player style signatures matched before and after.
  Reduced motion stopped the wide hero's record animation.
- The playlist owner could open the private page and API. The guest went to
  sign-in and the API returned 401. A different signed-in user got 404 from
  both entry points. Disabling Music withdrew its public route and media
  endpoint and disabled the Studio preview while keeping the assignment.
  Unassignment restored the browse heading PNG byte for byte. Restoring the
  configuration history reapplied Jade.
- Production build and TypeScript passed with 1,043 runtime manifests. On
  disposable PostgreSQL 17 with 294 migrations, six suites passed as UID 1000
  without a project `.env`. These covered configuration and owner history,
  Solution Packs v2, Visual Studio, playlist audiences and artist profiles.
  Forty-three focused unit tests, the source, architecture, security, audit,
  locale and Graphify checks passed. React Doctor reported one advisory on
  the existing same-origin Studio iframe.

The local receipt, Chromium screenshots and repro scripts are under
`var/platform-phase-0`, with images in `music-theme-after`. To roll back,
select site inheritance for Music and publish. Other assignments retain their
current selections. Cinema is the next public target. Installable Section
packages and their commercial lifecycle remain open.

## Cinema section theme — 2026-12-05

Site Studio assigns `cinema-ember` (اخگر سینما) to the catalogue. The scoped
palette reaches the shared media content and the placed Cinema Builder landing.
The existing movie and series detail templates keep their owner-rendered
controls. Shared chrome and the standalone Watch player keep their Unified
appearance. The inherited design keeps its layout. Its green dubbing badge
now uses darker text for contrast.

- Chromium compared 30 populated landing, movie browse, series browse, film
  and series cases in each assignment state. Persian ran in light and dark
  at 390 and 1,440 px. The legacy bilingual runtime also covered English at
  390 px dark and 1,440 px light. Scoped axe reported zero violations after
  the dubbing-badge correction. The selected CTA, filter and season controls
  passed contrast checks. The wide hero CTA cleared the support launcher.
  Keyboard focus, reduced motion and viewport overflow were also checked.
- Both Studio preview sizes showed the draft before publication. The real
  filter form, a placed Builder landing and two exact-entry Builder templates
  retained their content. The legacy film URL redirected through the existing
  canonical alias. Season selection by keyboard opened the second season's
  links. The actual hosted sample played in both film and episode players.
  The allowed group member could open and play the restricted title. A guest
  got 404 on its detail and media endpoint and a denied Watch view.
- The public download entry returned through the existing media handler.
  Music, Games and the standalone Watch player matched their style controls
  before and after the assignment. Disabling Cinema withdrew the public
  route and media endpoint, stopped Studio preview and retained its selection.
  Unassignment restored the browse heading PNG byte for byte. Restoring
  history reapplied the selection.
- Production build and TypeScript passed with 1,043 runtime manifests. Nine
  connected suites passed against disposable PostgreSQL 17 with 294 migrations
  as UID 1000. These covered configuration and owner history, Solution Packs
  v2, Visual Studio, Cinema discovery, calendar, formats, people and canonical
  aliases. Forty-one focused unit tests, source, architecture, security, audit,
  localization and Graphify passed. React Doctor reported one advisory on
  the existing same-origin Studio iframe.

The local receipt, Chromium captures and repro scripts are under
`var/platform-phase-0`, with final images in `cinema-theme-after`. To roll
back the independent palette, select site inheritance for Cinema and publish.
Games is the next public target.

## Games section theme — 2026-12-05

Site Studio assigns `games-cobalt` (کبالت بازی) through the existing
versioned settings. The Games catalogue, rankings, calendar, franchises,
detail and placed Builder landing receive the scoped palette. The Builder
detail retains the original reviews, requirements and release actions. The
theme pairs different text colors with the filled and neutral controls. The
inherited dark franchise gained more readable year labels.

- Chromium compared 32 populated landing, browse, game detail and franchise
  cases in each assignment state at 390, 768, 1,024 and 1,440 px. Persian ran
  in light and dark. The bilingual runtime also covered English at 390 px
  dark and 1,440 px light. Scoped axe reported zero violations after the
  franchise year correction. Contrast, keyboard focus, reduced motion and
  viewport overflow were checked.
- Both Studio preview sizes showed the draft before publication. Keyboard
  navigation switched the featured game. The real search and platform form
  filtered the catalogue. Populated rankings, release calendar, created
  launch and detail Builder templates, and approved reviews were checked.
- Chromium received the synthetic ZIP from a public download. The released
  update and allowed group member could download through the existing routes.
  The future update and a guest checking the group-limited title and link
  got 404. Cinema, Music and the shared navigation matched their control
  styles. Module-off withdrew the route and download endpoint and disabled
  Studio preview while retaining the choice. Unassignment restored the
  browse heading PNG byte for byte. History restore reapplied the theme.
- Production build and TypeScript passed with 1,043 runtime manifests. Eight
  connected suites ran as UID 1000 against disposable PostgreSQL 17 with
  294 migrations. Configuration and owner history, Solution Packs v2, Visual
  Studio, editorial Games, canonical aliases, release notifications and the
  real HTTP release gate passed. The history fixture now checks actual
  retention and uses a recent baseline for its final restore. The existing
  Games release-notification suite now uses the shared source loader.
  Thirty-five focused unit tests, source, architecture, security, audit,
  localization and Graphify passed. React Doctor reported one advisory on
  the existing same-origin Studio iframe.

Screenshots, receipts and the local replay are under `var/platform-phase-0`,
with final images in `games-theme-after`. To roll the Games theme back,
select site inheritance and publish. Software is the next public target.

## Software section theme — 2026-12-05

Site Studio assigns `software-amethyst` (آمتیست نرم‌افزار) through the
existing versioned settings. The scoped palette reaches the catalogue,
category, Software landing in the Builder, detail, release archive and
individual release. In both assignments, the narrow release view places
the copy button below the wrapping SHA-256 value. The inherited dark
view gained a readable “مشاهدهٔ بیشتر” action.

- Chromium compared 42 populated views in each assignment state at 390,
  768 and 1,440 px. Persian ran in light and dark. The bilingual runtime
  also checked English at 390 px dark and 1,440 px light. Scoped axe
  reported zero violations, including the placed Builder landing. Keyboard
  focus, overflow and the 390 px checksum and copy-button alignment passed.
- Both Studio previews showed the draft before publication. Windows/ARM64
  filtering and the history tab worked. A real clipboard read and the
  SHA-256 calculated from the downloaded synthetic ZIP matched the
  displayed value. Draft and future releases were concealed. A guest was
  denied the group-restricted link and the authorized member downloaded it.
- Published Builder landing and detail templates retained their intended
  content, and Games and Cinema matched their control styles. Turning the
  module off retained the setting and withdrew the routes and Studio preview.
  Unassignment restored inheritance. Configuration history restored the
  saved independent palette.
- The production build and TypeScript passed with 1,043 runtime manifests.
  Eight suites passed against disposable PostgreSQL 17 with 294 migrations.
  Configuration and owner history, Solution Packs v2, Visual Studio,
  canonical aliases and Games notifications ran as UID 1000 against a fresh
  database. The Software compatibility and release suites exercised the
  isolated app over HTTP. Forty-one focused unit cases and source,
  architecture, security, audit, localization and Graphify checks passed.
  React Doctor reported one advisory on the existing same-origin Studio
  iframe. The check used repository SDS tokens and the real browser.

The local replay, receipts and screenshots are under `var/platform-phase-0`,
with final images in `software-theme-after`. To roll the palette back,
select site inheritance for Software and publish. Forum is the next public
target. Its protected inherited board, topic and signed-in composer have
12 baseline captures at 390 and 1,440 px in both appearances. A private
topic with a forum-group grant returned 404 for a guest and 200 for a member.

## Forum section theme — 2026-12-05

Site Studio assigns `forum-teal` (فیروزهٔ تالار) to the board, categories,
topics and editor. The theme colors the forum's own toolbar, banners, cards
and composer. The composed site navigation and Community directory retain
their established presentation. Author group and rank labels keep their
colored borders and readable text. The composer has a visible keyboard
outline and readable placeholders in both appearances.

- Chromium compared 28 populated views in each assignment state at 390,
  768 and 1,440 px. Persian ran in light and dark. The bilingual runtime
  added English at 390 px dark and 1,440 px light. There was zero overflow
  and scoped axe reported zero violations, including the placed landing,
  Markdown preview and opened reply field. Twelve inherited views matched
  the original color signatures. Unassignment restored the hero styles
  and its heading capture byte for byte.
- Both Studio previews showed the draft before publication. The real
  category and topic routes kept their content. Chromium exercised Tab focus
  on the composer fields, keyboard activation of the Markdown preview,
  opening a reply and preserving the category in the guest login return.
- The placed Builder landing used its assigned palette. A request to
  `/forum?page=2` returned the existing topic list. The private-category
  route denied guests and admitted the explicitly authorized group reader
  without a reply action. Module-off withdrew board, topic and preview
  while retaining the assignment. Version history restored the palette.
- With Forum closed, guests, ordinary members and unrelated staff saw the
  maintenance notice under the requested URL. A Forum section manager and
  the owner still reached the board and topic. API closure returned 503.
  The local HTML rewrite returned 200 with its notice and Retry-After.
  The reliability handoff records the unresolved [HTTP status discrepancy](RELIABILITY_MEDIA_ADMIN.md#section-maintenance-http-status--2026-12-05).
- The production build and TypeScript passed with 1,043 runtime manifests.
  Ten native connected suites passed as UID 1000 against disposable
  PostgreSQL 17 with 294 migrations. Configuration and owner history,
  Visual Studio, Solution Packs v2, maintenance, board, moderators, groups,
  profiles and flags ran. The 56 focused unit cases and source, architecture,
  security, audit, i18n and Graphify checks passed. React Doctor reported its
  existing same-origin preview iframe warning.

The local Chromium screenshots and receipt are in
`var/platform-phase-0/forum-theme-after`. Select site inheritance for Forum
and publish to return to the default. Store is the next independent target.

## Store section theme — 2026-12-05

Site Studio assigns `store-copper` (مس فروشگاه) to the storefront, catalogue
and public product details. The scope follows the Catalogue owner on the
native and Builder paths. Shared navigation, buyer dashboard, cart and
checkout use their existing presentation. The approved inherited Store
composition was compared against its local baseline.

- Chromium compared 35 populated landing, category, search, physical
  and digital product views in each assignment state at 390, 768 and
  1,440 px. Persian ran in light and dark. The bilingual runtime added
  English at 390 px dark and 1,440 px light. No horizontal overflow and
  zero scoped axe violations were observed. Twenty inherited Persian
  views matched their baseline color signatures.
- Both Studio previews rendered the draft before publication. The mobile
  filter dialog kept the selected palette in the browser's top layer,
  opened with the keyboard, closed on Escape and returned focus. A
  physical product variant went through the real cart API. The selected
  product and variant IDs and the visible cart line matched the fixture.
- A published Builder Store landing used the assigned palette; a filtered
  request and `/products?page=2` returned the native listing. A published
  Builder product template kept one purchase section. The placed landing,
  product template and filter dialog each returned zero scoped axe
  violations. The shared header and assigned Forum colors matched their
  controls. The real cart view had no Store theme scope.
- Module-off withdrew catalogue, details and preview while retaining
  the assignment. Studio unassignment returned to inheritance. The actual
  configuration-history restore recovered the selected palette.
- The production build and TypeScript passed with 1,043 runtime manifests.
  Eight suites passed as UID 1000 against disposable PostgreSQL 17 with
  294 migrations. Configuration and owner history, Visual Studio, Solution
  Packs v2, category templates, guest cart ownership, cart writes and
  checkout snapshot ran. Seventy-six focused unit cases and source,
  architecture, security, audit, i18n and Graphify checks passed. React
  Doctor completed its scoped diagnostics with warnings on existing
  Studio and Catalogue code. Its maintainability pass was incomplete.

The local Chromium screenshots and receipt are in
`var/platform-phase-0/store-theme-after`. Select site inheritance for Store
and publish to return to the approved default. Community is the next
independent target. An inherited baseline of 16 views covers its directory,
feed, post and profile with no horizontal overflow. The fixture's
followers-only post returned 404 to a guest.

## Community section theme — 2026-12-05

Site Studio assigns `community-rose` (رز جامعهٔ کاربری) inside the member
directory, feed, post and Community profile. The shared site chrome and
Forum's separate palette retain their owners. Inline post links now have
a persistent underline in both the inherited and assigned appearances.
The signed-in post composer has an explicit keyboard-focus outline.

- Chromium compared 28 populated views in each assignment state at 390,
  768 and 1,440 px. Persian ran in light and dark. The bilingual runtime
  added English at 390 px dark and 1,440 px light. No viewport overflow
  and zero scoped axe violations were observed in the final run. Sixteen
  inherited Persian views matched the original color signatures.
- Both Studio previews showed the draft before publication. The real tag
  result, private-profile state and signed-in following feed were shown.
  A guest got 404 for the followers-only post and the authorized follower
  reached it. Tab reached the signed-in composer with a visible outline.
  The signed-in feed separately passed the scoped axe scan.
- The Forum tab kept its place within the Community profile. Toggling
  Community off preserved the canonical profile's Forum fallback and
  withdrew the directory, feed and Studio preview. The assignment
  remained configured. Unassignment restored inheritance and version
  history restored the saved palette. The independent Forum style matched
  its control.
- The production build and TypeScript passed with 1,043 runtime manifests.
  Ten connected suites used disposable PostgreSQL 17 with 294 migrations.
  Configuration and owner history, Visual Studio, Solution Packs v2,
  Community moderation and block coverage, canonical profile merges,
  Forum profiles, upload admission and actual HTTP profile privacy ran.
  The 49 focused unit cases and source, architecture, security, audit,
  locale and Graphify checks passed. React Doctor reported the existing
  iframe warning and incomplete maintainability analysis.

Screenshots, receipts and the local replay are under
`var/platform-phase-0/community-theme-after`. Select site inheritance
for Community and publish to roll back the palette. Support follows as
a Core account-content target. Eight baseline views of the populated
inbox and conversation at 390 and 1,440 px passed without overflow.

## Support section theme — 2026-12-05

Site Studio assigns `support-sky` (آبی پشتیبانی) to the account ticket
center. The inbox, status controls, thread and request form use its palette
inside the existing Account shell. When Support inherits, it uses the
active Account palette. The same canonical TicketCenter retains its
workspace checks and operations.

- Chromium compared 14 populated inbox and conversation views in each
  assignment state at 390, 768 and 1,440 px. Persian ran in light and
  dark. The bilingual runtime added English at 390 px dark and 1,440 px
  light. Eight inherited views matched the original color signatures.
  The matrices and mobile request form had zero scoped axe violations
  and the tested pages stayed within the viewport.
- Both inert Studio previews rendered the draft before publication.
  The member opened an owned thread with both messages, tabbed to its
  row, filtered to an empty state and opened the request form. The other
  account's ticket did not appear, its API read was denied and a guest
  request got 401. The Account dashboard, staff tickets and Cloud
  workspace had no Support scope. Cloud was enabled only for the
  isolated control and then restored.
- Removing the Support assignment inherited the selected Account palette.
  Version history restored the Support palette without changing Account.
- The production build and TypeScript passed with 1,043 runtime manifests.
  Seven native connected suites passed as UID 1000 against disposable
  PostgreSQL 17 with 294 migrations. Configuration and owner history,
  Visual Studio, Solution Packs v2, ticket workspaces, ticket claims and
  problem reports ran. The 53 focused unit cases and architecture,
  security, audit, i18n and Graphify checks passed. React Doctor reported
  its existing iframe advisory and incomplete maintainability analysis.

The local Chromium screenshots and receipt are in
`var/platform-phase-0/support-theme-after`. Select site inheritance for
Support and publish to roll back. CRM is the next independent target.
Eight inherited desktop and mobile views of the populated CRM desk and
customer detail had no viewport overflow. Unrelated staff received a
403 from the customer-detail API.

## CRM section theme — 2026-12-05

Site Studio assigns `crm-petrol` (آبی پروندهٔ مشتری) beneath the
permission-filtered Admin shell. The desk, customer record, opportunities,
follow-up queue and engagement share the independent content palette. The
Admin menu retains its selected Admin design. Optional livechat controls
still follow the existing module state.

- Chromium compared 14 populated and filtered desk and file views in
  each assignment state at 390, 768 and 1,440 px. Persian ran in light
  and dark. The bilingual runtime added English at 390 px dark and
  1,440 px light. Eight inherited views matched the original shell token
  signatures. Scoped axe reported zero violations or viewport overflow
  in the matrices and the three desktop opportunities, queue and
  engagement views.
- Both inert Studio previews showed the draft before publication. Staff
  used the real search form and opened the customer record. Unrelated
  staff received API 403. With livechat off, the authorized record
  remained available, the optional opportunity action was hidden and
  the CRM theme persisted. Staff tickets stayed outside the theme scope.
- Removing the assignment inherited the selected Admin palette.
  Version history restored the saved CRM theme without changing Admin.
- The production build and TypeScript passed with 1,043 runtime manifests.
  Eleven native connected suites passed as UID 1000 against disposable
  PostgreSQL 17 with 294 migrations. Configuration and owner history,
  Visual Studio, Solution Packs v2, customer desk, both follow-up suites,
  opportunities, quotations, engagement and currency scope ran. The
  34 scoped unit cases and source, architecture, security, audit, i18n and
  Graphify passed. React Doctor reported its existing iframe advisory
  and incomplete maintainability analysis.

The local Chromium screenshots and receipt are in
`var/platform-phase-0/crm-theme-after`. Select site inheritance for CRM
and publish to return to the Admin palette. Retail and Repair follow.

## Retail and Repair section themes — 2026-12-05

Site Studio assigns `retail-amber` (کهربای صندوق) to the in-store
cashier, returns, registers and shelf labels. `repair-slate`
(سنگ‌لوح تعمیر) reaches the Forms-owned in-store intake and public
tracking. Repair invoices still use the cashier. The Admin shell and
online order views retain their own styles.

- Chromium compared 25 populated or interactive views in each assignment
  state at 390, 768 and 1,440 px. The matrices covered the cashier,
  registers, labels, intake and tracking in Persian light and dark.
  Twenty inherited views matched the original color signatures. There
  was no viewport overflow or scoped axe violation.
- Both inert Studio previews rendered drafts in light and dark. The
  cashier showed its existing transaction controls and the new layout
  wrapper had no box in print media. The browser exercised the actual
  paper-code lookup with a task-owned synthetic receipt. The result
  moved focus to its heading area, omitted private form answers and
  tracking code from the response, and produced zero scoped axe issues.
- Forms-off withdrew the tracking route and Repair preview. In-store-off
  withdrew intake and the Retail preview while keeping public tracking.
  The streamed admin intake returned its not-found document. Both choices
  remained configured. Changing Repair to inheritance kept the Retail
  choice and configuration history restored both assignments.
- Production build and TypeScript passed with 1,043 runtime manifests.
  Nine connected suites passed as UID 1000 against disposable PostgreSQL
  17 with 294 migrations. Configuration and owner history, Visual Studio,
  Solution Packs v2, cashier, counter intake, repair invoice, tracking and
  approval ran. The approval fixture used its declared HTTP origin for
  the test session cookie. Eighty-six scoped unit cases and architecture,
  security and audit checks passed. React Doctor reported its existing
  iframe advisory and incomplete maintainability analysis.

The local Chromium screenshots and receipt are in
`var/platform-phase-0/retail-repair-after`. Select site inheritance
for either target and publish to roll back that target.

## Installable Section palettes — 2026-12-05

The uploaded-packages owner admits a local, declarative ZIP with two
accessible palettes and one registered target. It records local admission
and reuses the package ID, revisions and retained uninstall. Studio lists
the ZIP only for its intended section and publishes through the usual
SiteConfig assignment and history. The same scope uses host tokens for
bundled and installed themes. Admin supplies the resolved palette from
its server layout to the existing interactive shell.

- Chromium installed a Journal ZIP through the keyboard-operated file
  chooser. Both Persian Studio previews applied the draft before
  publication. Guest, foreign Origin and cookie-only writes received 403.
  The published design reached the listing and a populated article across
  four combinations of 390 and 1,440 px with light and dark appearance.
  The control compared eight Journal views in each of the original,
  assigned and restored states. Music and the shared document palette
  kept their recorded signatures. Module-off withdrew the Journal route
  and kept the assignment. Uninstall required clearing the assignment.
- A second ZIP applied in the Admin shell at 1,440 px. Its Studio iframe
  remained inert. Journal content, Journal previews and the assigned Admin
  shell had zero scoped axe violations. Inspected screenshots include the
  mobile article, mobile preview and desktop Admin. Browser artifacts are in
  `var/platform-phase-0/section-pack-browser`, with the JSON receipt.
- The production build and embedded TypeScript passed in 252.5 s with
  1,043 runtime manifests. Fifty-three scoped unit cases and ten native
  suites passed against a freshly migrated PostgreSQL 17 database as UID
  1000. The suite exercised installer permissions and archive shape,
  package and Studio rollback, incompatible fallback, a real SQL race
  between assignment and uninstall, Unified collisions, retained bytes
  and legacy packages. Synthetic repository signing and vendor admission
  confirmed that a Section ZIP cannot create a commercial release or
  install receipt under the current contract. Source, architecture,
  security and audit checks passed. React Doctor reported zero errors and
  13 advisories, including its existing same-origin preview iframe rule.
- Roll back a selection with Studio inheritance or configuration history.
  Restore a palette's previous manifest in package history. Unassign
  the target before withdrawing the package. Settings, revisions and files
  remain inside the retained package.

The [ZIP format and operating steps](../../PACKAGES.md#قالب-مستقل-یک-بخش)
cover the local path. The
[commercial continuation](COMMERCIAL_MODULARITY.md#signed-section-palettes--2026-12-05)
adds signed distribution and local entitlement checks.

## Developer Studio text editing and manifest preview — 2026-12-05

The Packages editor compares open drafts and earlier text revisions in pairs.
File mutations and revision restore use fingerprints of the original file or
history entry. A stale request receives HTTP 409 and preserves the operator's
draft. Existing Admin API callers can omit the additive fingerprints. History
offers restore for editable text entries with a recorded previous state.

Manifest validation runs the same package checks used on save. An editable local
Section palette shows an isolated light or dark sample using the host's semantic
tokens. The installed package, assignment and revision history are read for the
preview. The browser test checks the actual published article before and after the
preview. Find and Replace searches exact characters in the open file and updates
the draft, which goes through the regular save path when submitted. `Tab` moves
into and out of the editor. `Alt+I` indents. `Ctrl+F` in the editor opens Find.

Native PostgreSQL verified seven package suites, including text restore, stale
and conflicting commands, strict audit rollback, unsupported media history,
manifest shape, permission and scope, and draft validation without writes to
the package, Site Config or audit. Ninety-three scoped unit tests and the source,
architecture, audit and security gates passed. The independent source review
identified a legacy media-history action that could not restore its file. The
editor and store now restrict restore to text entries. React Doctor reported
zero errors and three advisories covering component complexity and conditional
loading cleanup.

The final production build completed in 323.9 seconds, including TypeScript
and 1,044 runtime trace manifests. Chromium exercised comparison, keyboard
editing, stale save, stale restore, text deletion and recovery, literal search,
and guarded manifest preview. Eight scoped axe scans at 390 px dark and
1,440 px light returned zero violations. The 320 px dark editor with a long
package name matched the viewport width. The browser receipt and screenshots
are in `var/platform-phase-0/developer-studio-browser`. Earlier scans exposed
low contrast in the selected file and line numbers. The final screenshots
show those elements, focus indicators, the search card and both palette views.

A follow-up marked added and removed or edited lines inside both comparison
panes. The bounded line comparison preserves the source text and distinguishes
an empty file from an absent file. The 310.6-second build, 96 scoped units
and all eight Chromium axe scopes passed. The browser receipt includes the
visual markers and the Persian line count.

Use the existing editor history to recover installed text. Withdrawing this
editor slice needs no database migration. It leaves the existing trusted
package build and release path in place. [Editor contract](../../specs/package-crud/SPEC.md).

## Private package draft recovery — 2026-12-05

The operator can save and recover a private file draft in the same editor.
Packages stores it by canonical user, package and text file. Opening a stored
draft reloads the installed file before presenting the comparison. The operator
can then edit or save the reconciled text. Saving an earlier version does not
clear another window's newer draft. `PackageDraft` is additive in migration
`20270524120000_package_editor_drafts`. Reinstall can recover retained drafts.
Deletion of the canonical user removes their drafts through the foreign key.

- PostgreSQL 17 applied the migration on a populated local database and replayed
  all 296 migrations on a fresh isolated database. Eight native package suites
  and 93 scoped units passed. Native coverage includes separate staff identities,
  a concurrent create, stale writes and discard, strict audit rollback, export
  isolation, package withdrawal, reinstall and user removal.
- The 316.5-second production build passed TypeScript and checked 1,045 traces.
  Chromium exercised recovery at 1,440 px light and 390 px dark, guest/public
  boundary and Origin policy, a conflict during draft save, retention during a
  competing publish, and a matching save or discard. Both scoped axe scans
  reported zero violations. See `var/platform-phase-0/private-draft-browser`.
  Source, architecture, audit, schema parity, release migrations and security
  gates passed. Scoped React Doctor reported zero errors and six advisories.
- The existing package file can be restored using package history. When rolling
  back the application build, retain the additive table so a corrected build
  can recover existing private drafts. [Contract](../../specs/package-crud/SPEC.md).

## Unified child themes — 2026-12-05

The Unified theme library creates a named local copy from a registered code
theme. Site Config keeps the copied light and dark colors, radius, and existing
`extends` link for the parent shell. The author's name survives subsequent
design edits. The existing Studio revision controls when the child becomes
public and saves the previous theme selection and library for restoration.
The live design frame is inert, denies forms and pop-ups, and receives unsaved
tokens only through the same-origin Studio parent.

- PostgreSQL native checks for configuration history, Visual Studio, local
  Section packages and repository Section palettes passed. The configuration
  test verified the bundled parent, local token changes, duplicate and
  Section-parent rejection, stale write denial, and rollback.
- The 308.9-second production build passed TypeScript and checked 1,045
  runtime manifests. Seventy-nine related unit tests and the source,
  architecture, audit, schema and security gates passed. Scoped React Doctor
  found zero errors and eight advisories, including the same-origin live
  preview frame combination.
- Chromium created a child through the keyboard, rejected an invalid and a
  duplicate identifier, changed its accent in the inert preview, verified the
  draft and published public homepage separately, and restored the previous
  design through Site Config history. The 1,440 px light and 390 px dark
  creation forms passed scoped axe and viewport checks. Receipt and inspected
  images are in `var/platform-phase-0/unified-child-theme-browser`.

Restore the published configuration version to undo activation and library
changes. This flow covers local Unified child themes. Scoped child packages,
linked parent updates, and approval for shared sensitive themes remain open.
[Spec](../../specs/visual-site-studio/SPEC.md#unified-child-theme-authoring).

## Studio read-only preview traffic — 2026-12-05

The compiled Unified preview originally sent `/api/analytics/collect`,
`/api/metrics/vitals`, and requested `/api/promo/serve` from the embedded
homepage. The browser receipt intercepted these requests on the isolated
host. The preview adapter now recognizes an explicit same-origin iframe
navigation from `/admin/studio`, strips externally supplied preview state,
and applies private cache and indexing rules for the frame. The root omits
automatic telemetry, PWA controls, pop-ups, site scripts, and player session
restoration in that document. Promotional placements skip their requests.
The existing permission, maintenance and module gates still own the page.

Seven native PostgreSQL suites passed, including analytics, pop-ups, Studio,
configuration history and package controls. The final production build checked
1,045 runtime manifests in 315 seconds. The broader unit batch passed 182 cases.
Its prior run identified outdated assertions for the maintenance transport and
the Admin shell split. Tests now exercise the streamed 503 body and nonce and
check navigation and scoped styles in the actual shell. React Doctor reported
zero errors and five advisories. Chromium checked private cache and indexing
headers, a regular visit using the same query string, and live counters in the
isolated PostgreSQL database. The iframe made no requests to the watched
collectors. The normal view added one analytics visit and one popup view.
`var/platform-phase-0/studio-preview-traffic-receipt.json` records those values.
On that same build, Chromium reran twelve scoped axe checks across the editor,
private draft recovery and Unified child form. The local Section package run
also checked eight Journal views per state, two previews, the Admin shell and
three denials, with zero scoped axe violations.
[Scope and acceptance](../../specs/visual-site-studio/SPEC.md#read-only-studio-preview-traffic).

## Linked child palettes for sections — 2026-12-05

Studio creates a named local palette from a bundled or installed parent for
the same section. The package keeps the direct parent identifier and only
the user's overrides. Creation adds a Studio choice. The existing conditional
configuration publish applies it. The Section resolver merges colors and shape
after it verifies the parent's availability and any required repository
entitlement. Invalid or unavailable parents fall back with the assignment and
local package retained. Package editing and import retain the original parent.
Signed distribution still uses the existing complete Section palette format.

- The final isolated production build and TypeScript passed in 291.2 seconds
  with 1,046 trace manifests. The scoped unit batch passed 183 cases. Nine
  native PostgreSQL suites covered local and commercial packages, configuration
  history, stale editor writes, private drafts, strict audit and source rules.
  The child cases exercised duplicate IDs, contrast, nested parent denial,
  parent changes, retained withdrawal and certificate expiration, renewal and
  revocation. Source, architecture, audit, schema and security gates passed.
- Chromium operated the form by keyboard at 1,440 px light and 390 px dark,
  checked the draft and public article separately, published and restored the
  assignment, and checked guest and missing Origin denials. A second Chromium
  run installed a parent through the isolated signed repository, assigned its
  child and observed fallback after revocation while retaining the choice and
  package. Five scoped axe checks across these two browser runs returned zero
  violations. React Doctor had zero errors and seven advisories. Receipts and
  reviewed form screenshots are under `var/platform-phase-0/section-child-browser`
  and `var/platform-phase-0/repository-section-browser`.

To roll back, reassign or clear the child in Studio. Keep the local package if
the parent will be reinstalled or relicensed. No data migration is needed
for this format. [Section palette contract](../../specs/section-theme-assignments/SPEC.md#linked-child-palettes-in-studio).

## Code package source review

The Extensions list and Developer Studio open the same centered, keyboard
accessible review before preparing staged source. It shows the package,
version, destination and sorted file paths with byte counts. The existing
`extensions.code` guard authorizes the private, no-store response. The
response excludes file contents, credentials and absolute filesystem paths.
The server checks the review token against the staged bytes and configured
destination in the transaction that admits the apply. A changed snapshot or a
cancellation in progress returns 409 and requires a fresh review or recovery.
The existing cancellation and resume paths retain their recorded operation.
Bodyless requests retain compatibility; both Admin entry points send the
token for source preparation. The receipt covers source preparation. Build
validation and deployment have separate evidence requirements.
Git review also indicates whether a changed commit sends the configured
deployment request. It exposes neither that endpoint nor its credentials.

- Exact PostgreSQL production build completed in 282.4 seconds with 1,046
  trace manifests. Source, architecture, audit, security and diff checks
  passed. React Doctor reported zero errors and six existing advisories.
- Six connected suites passed on the isolated migration-backed PostgreSQL
  fixture as an ordinary role. The code apply suite exercised changed source,
  changed destination, concurrent cancellation, identical snapshot replay,
  local source effects and crash recovery. Its Git path used synthetic
  responses.
- Chromium opened and closed the dialog by keyboard at 1,440 px light and
  390 px dark and checked focus return, centering, Persian direction and zero
  scoped axe violations. A second session changed the staged file. The
  original dialog got 409 and showed the newest review on reload. Guest and
  missing Origin requests received 403. The stale attempt created no source
  directory. Screenshots and receipt are in
  `var/platform-phase-0/code-stage-review-browser/`.

The existing worker's isolated full build and a sealed package approval
receipt still need to be connected to this flow. The slice requires no
migration. To revert the UI, restore the previous launch controls and leave
recorded operations and their backup directories available for recovery.

## Syntax-aware Developer Studio source field

The existing package editor uses CodeMirror on its own Admin route. The
language modules load on demand for TS/TSX, CSS, HTML and JSON. Plain text
remains editable and suggestions come from local language analysis. The
file's source is LTR inside the Persian form. Filename and controls have
separate mobile rows and the scroll region is reachable by keyboard. Save,
search, indentation and revision controls use the existing file API and
stale-write tokens. The physical Alt+I shortcut works across layouts.

- Exact final production build completed in 278.3 seconds. The package CRUD,
  private draft and code apply suites passed on isolated PostgreSQL as the
  ordinary fixture role. Fifty-one package/editor units passed. Source,
  architecture, security and audit checks passed.
- Chromium at 1,440 px light and 390 px dark exercised local suggestions by
  shortcut and button, undo, the physical indentation key, scroll focus,
  long manifest lines and exact saved Persian text. The existing editor
  browser suite replayed keyboard navigation, search/replace, stale save and
  restore, deletion recovery, private drafts and manifest preview. Twelve
  scoped axe checks across these three runs returned zero violations.
  Final screenshots and receipts are in `var/platform-phase-0/` under
  `source-editor-browser`, `developer-studio-browser` and `private-draft-browser`.
- The lockfile adds 21 MIT packages without changing existing locked entries.
  The upstream notices ship with the application at
  [the source-editor notices](../../../public/core/licenses/source-editor.txt).
  Local HTTP returned 200. Any future engineering dependency image must
  carry this same lockfile.

The editor does not submit source to a language-server or provider. The
existing server parser still decides whether a manifest or file can be
saved. To roll back, restore the previous source field while keeping the
file revisions and private drafts. There is no editor schema migration.

## Managed copy for the default footer

Studio's Public Text tab exposes the existing introduction and support card
through seven named SiteConfig copy slots. The form edits Persian and
previews the effective draft locally. The same reader supplies the public
footer after publishing. Each footer override falls back to its legacy
shared copy and then the original default. Reset removes the specific
override, and history can restore a published version.

A 320 px public browser run found a five-pixel horizontal overflow in the
shared MoboCom header. Its narrow layout now puts the brand and search above
the actions at up to 360 px. Both rows keep the original controls, keyboard
drawer behavior and RTL layout. In the mobile Studio form, reset buttons sit
below the input so they leave room for Persian text.

- Exact PostgreSQL production build completed in 270.4 seconds. The 23 site
  unit tests and both connected configuration/history suites passed. Source,
  architecture, Prisma schema, security and audit checks passed. The seven
  generated extension outputs matched a temporary index holding the generated
  stylesheet. AI engineering knowledge validated on the host and in the
  isolated runtime. React Doctor reported zero errors and four advisories on
  the existing Studio page.
- Chromium tested 1,440 px light and 390 px dark Studio, a 320 px public
  homepage, the keyboard draft preview, 409 after a stale save, publication,
  reset and recovery from history. Four scoped axe checks had zero issues.
  Five header scenarios covered guests and members at 320, 360, 390 and
  1,440 px, with visible controls, no horizontal overflow and focus returning
  from the mobile menu. The final screenshots and receipts are under
  `var/platform-phase-0/studio-footer-copy-browser` and
  `var/platform-phase-0/narrow-header-browser`.

To roll back copy, reset the affected entries or restore the previous
SiteConfig history version. The header change can be reverted through the
MoboCom theme stylesheet and its generated output.

The same build passed the Core and Magazine browser installer at 390 px
from an empty PostgreSQL database. The database recorded 296 applied
migrations, one first owner, one published test article and two audited
Magazine module changes. Creation during module-off left no record. The
separate connected installer suite passed on a fresh migrated database
and exercised the preserved Magazine jobs and notifications. The Journal
notification intents suite passed on its own isolated database.

## Signed build receipt at Git source admission

Git source apply can require a signed isolated-build receipt when the
deployment supplies `PACKAGE_BUILD_PROOF_PUBLIC_KEY`. Packages owns the
Ed25519 verification, receipt lifetime and matching review token. Approval
records the tested Git base, artifact and dependency digests with the
durable apply operation and audit. Before creating Git objects, planning
checks the branch against that tested base. Retries reuse their admitted
source, target and receipt.

The private build input pairs a descriptor with the exact archived package
files from the same authorized read. It refuses snapshots from before an
edit or target change. Developer Studio downloads that pair together and
verifies a returned receipt before enabling source preparation. The offline
operator command checks archive bytes and independently pinned destination
without materializing or running the package.

- Exact production build on the isolated PostgreSQL runtime took 278.0
  seconds. Five connected suites passed, including signed Git admission,
  unchanged-snapshot resume, exact build input, private drafts and Section
  palettes. The signature tests used fixture keys and the Git tests used
  a fake transport. Source, architecture, security and audit checks and
  52 package/editor unit tests passed. A scoped Semgrep run reported zero
  findings on three files. React Doctor reported zero errors and two
  advisories in the review dialog.
- Chromium verified the 12-file download and the offline preflight,
  rejected stale and forbidden requests, refused an invalid signature,
  accepted the synthetic receipt, and kept the confirmation button visible
  while scrolling with the keyboard. Four scoped axe checks had zero issues
  across the signed Git review and the regression of the original local
  review at 1,440 px light and 390 px dark. No browser Git write was issued.
  Final screenshots and receipts are in
  `var/platform-phase-0/package-build-proof-browser/` and
  `var/platform-phase-0/code-stage-review-browser/`.

The host-side Package issuer reuses the fixed engineering checks and
artifact seal through its own operator command. It launches an isolated
build from the exact Git archive and reviewed package bytes, using a local
digest-pinned dependency image and fresh socket-only PostgreSQL. It compares
the built package files with the requested snapshot during a separate
read-only seal. The host holds the signing key and records the receipt
beside its local configuration. This runs independently of the AI job,
approval and publish lifecycle. [Operator command](../../CODE-PACKAGES.md#صدور-رسید-روی-میزبان-ساخت)

- The local Linux Docker run completed on Git base `e96c12a7` with fixture
  keys and PostgreSQL 17. Production compilation and the trace check ran
  as UID 1000 on a read-only root without networking. Package admission
  verified the actual issued Ed25519 receipt, and an independent read-only
  seal matched its artifact digest. The artifact volume was the only
  retained Docker resource for that build. The tested host budget was
  10 GiB with a 5 GiB Node heap and four allocated CPUs. The issuer bounds
  the Next, Tokio and Rayon worker pools to stay under the container PID
  limit. The regular AI build path keeps its existing settings.
- Thirty-one scoped package and materialization tests passed. A second
  isolated run failed the fixed typecheck on a deliberate TypeScript error
  in the package. It issued no receipt and retained no volume. Static
  architecture and security checks passed.
- The existing host exporter copied the retained artifact into a fresh
  staging volume. The copy matched the signed seal, booted read-only and
  offline as UID 1000, and returned HTTP 200 from `/api/health/ready` with
  a separately migrated PostgreSQL instance and its own runtime header.
  Changing the staging manifest changed the computed seal and invalidated
  that copy. The fixture used synthetic production-format settings and
  loopback HTTP. Build and staging evidence is in `var/platform-phase-0/`
  (`package-build-issuer-result.json`, `package-build-runtime-result.json`).
  No traffic switch or live deployment ran.

## Sealed Package candidate preflight

Signed Git apply now records the source effect without calling the legacy
rebuild hook. The rule follows the admitted operation across key removal,
lost Git responses and retries. Classic Git applies retain the existing
callback claim. Operators using signed builds must disable independent
push-based rebuilds for that destination.

`verify-package-candidate.cjs` uses the Package input and receipt verifiers,
checks the exact bytes at the current pinned branch, and reseals the owned
Docker volume without executing candidate code. An actual isolated build
receipt matched a commit in a disposable local Git mirror and the retained
Docker artifact. The preflight rejected branch drift, an unrelated Git
change and a volume from a separate build. Diagnostic evidence is in
`var/platform-phase-0/package-candidate-result.json`.

The 32 scoped unit tests passed on Windows and as Linux UID 1000 with no
network. The 16 `package-apply.connected.cjs` checks passed as Linux UID
1000 on fresh PostgreSQL 17, including the signed lost-response path with
no callback and the classic path with one callback across retries. Source,
architecture, types and security checks passed. Scoped Semgrep reported
zero findings on five files.

Chromium used the existing production-built review component and routed
its review GET to the updated local backend. The signed case showed the
receipt requirement and the classic case showed the legacy webhook
notice at 1,440 px light and 390 px dark. The direct guest request was
forbidden, focus returned to the trigger, and four scoped axe runs found
zero violations. The browser issued no Git writes. Screenshots and reports
are in `var/platform-phase-0/package-candidate-browser/`. The disposable
backend and browser relay were removed after verification.

## Owner approval for a sealed Package candidate

Packages records explicit promote and rollback approvals by durable apply
operation in existing Settings, with a matching strict audit entry. The
POST route accepts the exact operation, commit and artifact from a full
administrator whose session is fresh and whose MFA policy passes. The host
worker rechecks current identity and approval expiry. Promotion still needs
the currently applied signed source and target. Rollback uses the observed
active operation even if a newer draft exists. Host observations are
idempotent and only the root-installed worker exposes their entry point.

TypeScript, source, architecture and security checks passed. Scoped Semgrep
reported zero findings on five files. The host worker bundle built on the
local checkout. All 33 focused unit tests passed on Windows and offline
as Linux UID 1000. All 18 connected Package checks passed as Linux UID 1000
with fresh PostgreSQL 17 and 296 migrations. The fixture refused missing
MFA, revoked sessions, wrong identity, drift and expired approvals.
The host adapter compares the whole approved identity, including operation,
target, base, commit, receipt, dependency and artifact digests.

## Native Package cutover and recovery

The root operator command `activate-package.cjs` uses the Package approval
adapter, pinned Git branch and sealed volume. Promotion uses the existing
backup, shared updater lock, native runtime slots and proxy owner. The
protected copy is resealed. The root-installed worker checks the existing
PostgreSQL migration inventory before starting it. Both local readiness
and proxied readiness require the exact runtime header. Rollback uses its
own fresh approval and checks the previous managed runtime's retained bytes.

A root-private routing receipt records the old and new routes before the
change. A switch that never reached verified readiness is reconciled to
the previous route. After verified cutover, reconciliation retries the
idempotent Package outcome. Until that receipt is resolved, Engineering
promotion, rollback and repair are fenced. The existing AI watchdog does
not automatically switch a Package runtime. Manual reconciliation after
an abruptly terminated process starts with operator inspection of the
existing host locks. [Operator commands](../../CODE-PACKAGES.md#فعال‌سازی-روی-میزبان-بومی)

Thirty-four focused tests passed on Windows and offline as Linux UID 1000.
The cutover unit test injected revoked approval at readiness, corrupt
retained code, unhealthy runtime, wrong proxy routing, temporarily failed
recovery and unavailable observation. Architecture and security checks
passed. Scoped Semgrep reported zero findings on eight host files.
All 18 connected Package checks passed again on fresh PostgreSQL 17 with
296 migrations. The compiled worker accepted the exact existing list and
refused a list with one migration omitted.

In Docker, the existing exporter copied the real signed artifact and the
copy's seal matched. Two offline Next runtimes on fresh PostgreSQL 17
served the readiness endpoint with separate headers. The actual switch
coordinator promoted through a disposable loopback HTTP proxy, completed
an interrupted observation and rolled back through the same endpoint.
The local adapter simulated installed owner approval and proxy control.
Nginx reload, systemd units and a live host were not exercised. Evidence:
`var/platform-phase-0/package-build-runtime-result.json`.

## Owner activation panel in Developer Studio

The Package editor now has an inline owner panel for signed Git source and
the latest reported host outcome. It shows the exact operation, commit and
artifact before recording approval. An approved operation remains pending
until the host reports the outcome. The editor keeps review results local,
fences stale requests, preserves a conflict message after refreshing and
restores keyboard focus after cancellation. A stale session can read the
status and must sign in again to make a decision.

The private GET uses the same canonical permission and transactional Package
owner as POST. Its result exposes the applicable hashes and deadline, with
no actors, credentials or runtime paths. The most recent observed operation
is retained beside its Settings receipt, including across newer source apply.
Scoped PostgreSQL 17 verification covered 296 fresh migrations, 19 Package
checks and the installed worker's migration check. Source, TypeScript,
architecture and security checks passed. React Doctor reported zero errors
and five advisories across the affected editor and panel. Scoped Semgrep
reported zero findings on three files. Figma was unavailable. The panel
uses the checked-in MoboCom tokens and current editor design.

The final production build completed on the disposable local app. Chromium
ran the real editor and API on PostgreSQL at 1,440 px light and dark,
390 px dark and 320 px light. It recorded both approvals, rejected eight
disallowed requests, verified keyboard cancellation focus and retained
the stale-source conflict after the candidate disappeared. The test seeded
the two host observations locally; it did not send Git writes or switch
host traffic. A low-contrast dark status badge was corrected and the final
eight scoped axe checks had zero violations and no panel overflow.
Browser receipts and screenshots are in
`var/platform-phase-0/package-activation-browser/`.

Native destination verification remains an operator release gate.
