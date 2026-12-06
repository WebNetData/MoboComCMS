# Independent section themes

The site-wide selection remains the Unified theme and the fallback. The first
Section theme applies to the Business Experiences directory, profiles, and
activity content. The header, section bar, footer, and other routes continue
using their current presentation. See the [platform contract](../../agent/contracts/platform-evolution.md#2-independent-module-themes).

## Selection and publishing

- An administrator with `settings.manage` chooses an eligible theme in the
  Themes tab of Site Studio. The selection is a draft until the existing
  publishing action succeeds. The embedded preview shows the actual route in
  a separate document. The selected ID and scope alone drive its local styles.
- SiteConfig gains an optional `sectionThemes` map. The first accepted key is
  `businesses`. A compatible entry must be installed and declared for that
  target by the bundled theme registry. A Section theme cannot be selected as
  the Unified theme.
- The Site Studio write uses its current Origin and revision checks, settings
  transaction, and configuration history. A legacy write that leaves the map
  out preserves the saved assignment. Publishing an empty map returns the
  target to the site theme. An earlier studio revision can restore its
  assignment or return the target to inheritance.
- When Businesses is disabled, its existing route and feature guards still
  apply. The saved assignment remains available for reactivation. A missing
  or incompatible theme falls back at render time. No schema migration applies.

## Acceptance

- Verify valid selection, missing or incompatible IDs, an invalid target,
  section-only rejection at the Unified entry point, stale writes and
  unauthorized writes, against freshly migrated PostgreSQL.
- In the browser, choose a draft, preview both themes, and open the ordinary
  public page before publication. Publish, compare the affected section to
  the shared shell and reference dashboards, then restore or unassign.
  Verify RTL, narrow and wide layouts, keyboard use, axe, and module-off
  behavior.
- Remove the assignment for an operational rollback. The registry and the
  configuration history keep the design available for re-use.

## First dashboard target

The Account route at `/dashboard` is the first dashboard target. Its layout
applies the eligible Section theme `account-indigo` around the existing
AccountShell. This scope includes the menu and mobile drawer. The `account`
and `dashboard` Design Studio templates retain their specific content overrides
inside that shell. An absent assignment retains the approved default account
appearance. The other dashboards and shared document retain their own scopes.

Studio edits one target in the assignment map and saves through the same
revisioned transaction. Its Account preview loads the authenticated dashboard
in a same-origin frame. The standalone recovery action clears all assignments
when the administrator chooses to restore default themes. Acceptance includes
the signed-out redirect, member routes, template precedence, keyboard operation and
the four dashboard reference views. Cloud and Pay use their guarded workspace
layouts. The Admin target depends on the independent Core recovery entry.

## Cloud dashboard target

Cloud uses the existing Hosting guard in `/cloud/dashboard/layout.tsx`.
The layout applies `cloud-harbor` around `CloudShell` after that guard allows
the workspace. Its menu, mobile dialog, service pages and empty states use
Cloud's existing semantic styles. Public Cloud routes and the workspace refusal
document retain their current style boundaries.

Studio uses the same assignment map and revision history. The Hosting module
state controls availability of the iframe. A disabled or restricted workspace
retains its normal response and the saved assignment. Acceptance includes a
visible fixture service and a detail page, the private route and role guards,
both appearances, the desktop sidebar, keyboard operation of the mobile
dialog, coexistence with Account and Businesses, module off/on, and
unassignment or Core recovery.

## Pay merchant dashboard target

The Pay merchant layout checks the module and merchant access before
applying `pay-merchant-lapis` to `MerchantShell`. The public checkout keeps
terminal branding, and the restricted states keep their current appearance.
Studio previews use the active merchant's ordinary route and disable
pointer and keyboard interaction with that frame. Test preview with a
disposable active merchant and test refusal with a separate Studio admin.
Verify merchant and financial contracts through the existing Pay reliability
workflow.

## Admin dashboard target

Admin theme assignment uses the existing Studio permission. The `admin-graphite`
tokens scope to the authenticated Admin shell and its filtered navigation.
The Core recovery document remains independent, including its sign-in
continuation. The Studio frame shows the authorized Admin shell with
interaction disabled.
Cover full and section-limited staff, the guest and member continuations,
filtered navigation, mobile menu keyboard behavior, all previously assigned
targets, and a reset through Core recovery while an Admin theme is active.

## Magazine target

Magazine has two public render owners under `src/modules/site/server/pages/blog`.
The `journal-amber` assignment scopes their content, including the landing,
archive and article, after the Journal module guard. Reader styles and Builder
templates continue to supply page-specific styles. ThemeHeader, the shared
section bar and ThemeFooter keep their established placement and palette.

Compare data-loaded default and assigned views. Include both languages
where enabled, archive search, comments, module-off, Studio preview, history
and fallback. Returning Magazine to site inheritance should preserve its
previous appearance and every other selection.

## Music target

Music uses the shared `MediaShell` for its landing, browse and detail
routes. Inventory both the shell and the Builder landing branch before
assigning a theme. Place Music tokens on the owning media content scope.
Keep the shared navigation, global player and any Cinema consumer at their
current scope. Verify a populated Music landing, track, album, browse and
private playlist authorization, plus Studio publication, module-off and
rollback using synthetic catalog data.

## Cinema target

Cinema shares the media shell and uses one detail owner for both movies and
series. Give the catalogue an independent optional palette after its existing
module and audience checks. Include the placed Builder landing and the
movie and series detail templates. Keep the shared navigation and standalone
`/watch/[id]` player at their current scopes.

Verify a populated movie and series with a season and episode. Exercise
canonical aliases, browse, visible watch or download entry points, audience
denials and the player as a control. Compare light and dark at desktop and
mobile widths alongside Music and Games controls. Verify Studio preview,
module-off, unassignment and history restore using synthetic records.

## Games target

Games uses the shared media shell for the landing, catalogue, rankings,
calendar, franchises and entry details. Extend the owning content scope and
the exact Games placement in the Builder. The existing portal palette and
fixed action treatments need scoped semantic colors in both appearances. A
game's entry template keeps the owner-supplied reviews and access controls.

Use published game and franchise fixtures. Verify the catalogue filters,
detail access and a synthetic playable or downloadable entry with its current
route and permissions. Include the placed landing and detail templates,
Studio draft and history, module-off, and the Cinema and Music controls.

## Software target

Software uses the shared media shell for the catalogue, category,
release index, software detail and individual release. Extend its content
scope and the placed Software Builder landing. Preserve the existing
light and dark control hierarchy and apply readable accents to the
release matrix, checksum and download controls.

Verify a published title and a selected release with platform compatibility,
a rendered SHA-256 checksum and a synthetic download. Include the
release-status access checks, Builder placement and entry template, Studio
preview, module-off and history restore. Compare isolated Games and Cinema
views against their pre-publication styles.

The local Software fixture under `var/platform-phase-0` seeded a title,
stable/future/draft releases, Windows arm64 and Linux x64 compatibility,
and SHA-256 values computed from its ZIP.

## Forum target

The Forum default is protected. Keep BoardIndex, topic and editor layout,
navigation, moderation and member permissions in their existing owners.
Apply the optional palette inside the Forum media content boundary and the
exact Forum placement in the Builder. A placed landing must agree with the
existing pagination behavior. Community uses its own styling.

Verify a populated BoardIndex, an existing topic with replies, and the real
new-topic and editor routes with authorized synthetic accounts. Compare
inherited screenshots at mobile and desktop widths in light and dark.
Include a private category, a forum section manager, maintenance notices,
module-off, Studio preview, history restore and an unaffected Community view.

The baseline receipt in `var/platform-phase-0/forum-theme-before` covers
12 inherited 390 and 1,440 px views of the board, topic and signed-in composer
in light and dark. The same browser run checked the private topic against the
existing forum-group grant with both a guest and a member.

## Store target

Store already owns its public catalogue and product details at `/products`
and `/products/[slug]`. Follow the existing catalogue and product page
owners for the opt-in presentation scope. Keep the section navigation,
public header and footer outside it. The unfiltered Store landing may use
a placed Builder page. Filters, search and pagination should still take
their established catalogue path. Product templates and variant, price
and stock views continue to read from the existing Catalogue owner.

Compare the protected default with the assigned theme in Persian RTL
at mobile and desktop widths in both appearances. Include a populated
catalogue, category, search, product kinds and a placed Builder landing.
Verify keyboard focus, module-off, Studio preview, history and isolation
from Forum, checkout and the shared navigation. Changes here apply to the
public catalogue presentation. Checkout, order and payment work have
their own acceptance and authorization requirements.

The local baseline in `var/platform-phase-0/store-theme-before` records
20 Persian Chromium views of the landing, a populated category, search,
one physical product and one digital product in light and dark at 390
and 1,440 px. None had viewport overflow.

## Community target

Community owns the member directory, activity feed, post view and Community
profile body. Apply its palette inside the existing media shell. The Identity
owner still resolves canonical profile addresses. With Community disabled,
keep the observed Forum-profile fallback and the existing 404 when neither
owner has an available profile. The Community composition has no landing
placement in the Builder.

Verify the directory, a public post, a populated profile and the following
feed in both appearances. Include a followers-only post or profile, published
visibility rules and a Forum tab embedded under a Community profile. Compare
inherited Persian desktop and mobile views against the baseline. Verify the
shared header and footer, Studio preview, history and the isolated Forum
palette.

The local Community baseline records 16 Persian Chromium views in both
appearances at 390 and 1,440 px. The directory, feed, public post and
profile stayed within the viewport. The followers-only post returned
404 to a guest.

## Support target

The authenticated account ticket center at `/dashboard/tickets` is the
Support target. Apply the optional palette inside AccountShell and its
Builder frame. Use a read-only Studio preview. Account still supplies the
parent palette if Support inherits. Deep links to an existing ticket
continue through their established dashboard routes. Support is Core owned and has no
independent module lifecycle switch.

Verify a populated ticket inbox, empty result and an owned conversation
with a visible reply form. Test account/Support palette precedence, keyboard
focus, Studio preview, history and cross-account denial. Cloud and Pay
workspaces, Mini App and staff ticket operations keep their respective
owners and appearance.

The local Support baseline covers the populated inbox and conversation
in eight light and dark Chromium captures at 390 and 1,440 px. The
customer's thread and reply form appeared. The second account's subject
stayed out of the list and the tested views had no horizontal overflow.

## CRM target

The CRM content lives below the Admin shell at `/admin/crm`. Its desk,
customer detail, opportunities, follow-up queue and engagement routes
share a content boundary and an inert Studio preview. With CRM inheritance,
the content keeps the active Admin palette. The existing permission
alternatives and CRM reads/writes own access. Optional livechat controls
remain gated by their owner while the desk loads when livechat is disabled.

Verify a populated and filtered desk plus the customer detail with a
synthetic role under the existing permission checks. Check inherited and
assigned appearances in Persian on mobile and desktop, theme isolation
from the Admin shell, the Store and Support surfaces, and a theme-history restore.
Retail and Repair remain separate targets because their cashier, intake,
tracking and invoice surfaces have different owners and acceptance gates.

Eight local inherited Chromium views of the CRM desk and fixture customer
detail at 390 and 1,440 px in both appearances had no viewport overflow.
The unrelated staff role received HTTP 403 for the saved customer record.

## Retail and Repair targets

Retail follows the in-store cashier, returns, registers and shelf labels.
Repair follows Forms-owned counter intake and public repair status. Repair
invoice creation still goes through the cashier and its Retail scope.
CRM customer files keep their own palette, including embedded repair
information. Studio uses read-only previews for both targets. Existing
Store, Forms and in-store module checks control every route as before.

Compare mobile and desktop Persian views in both appearances against the
local baseline. Verify register controls, pricing and payment confirmation
remain visible, without completing a browser sale. Check a synthetic paper
receipt through the existing repair lookup and the public result's redaction.
Keep print layouts, amount calculation, inventory, SMS and invoice state in
the current owners. Execute the cashier, forms, repair-tracking and repair
invoice connected suites in isolated PostgreSQL. Module-off, independent
settings and history need browser evidence.

The local baseline contains 20 Chromium views of cashier, registers, shelf
labels, intake and repair tracking at 390 and 1,440 px in each appearance.
None exceeded the viewport width.

## Installable section palettes from ZIP

The existing package installation accepts a declarative theme with
`design.sectionTarget` set to a registered target. It contains two complete
SDS palettes and a radius. The host checks normal text and muted text
contrast on the supplied background and surface in both appearances. A
section package contains `manifest.json` and may include a root README.
It has no inheritance, slots, stylesheets, pages, components, settings,
dependencies or executable content. Existing manifests without a section
target retain Unified behavior. The package ID and target stay associated
across upgrades, retained uninstall and manifest revision restore.

An administrator with `settings.manage` uploads the ZIP via the existing
package interface and chooses it in the target’s Studio panel. Studio
lists the SDK-validated palette under that target. The same-origin preview
applies host tokens in the existing preview frame. Assignment reuses
`SiteConfig.sectionThemes` and the existing conditional save, history and
audit. The installation neither changes that assignment nor writes a
Unified theme. Installed IDs remain reserved against Unified definitions
and inheritance, including during retained uninstall. Old callers that
omit `sectionThemes` keep current selections.

Render the target using the installed package only if its saved host
admission receipt, current SDK validation and compatibility all pass.
Otherwise use the inherited
appearance. Keep the saved assignment through an unavailable module and
allow the owner to clear an unavailable choice. An assigned package must
be unassigned before retained uninstall. Public files and contributions
exclude section palette packages. The existing repository install rejects
this new shape in this slice. Signed commercial installation needs a
verified source and entitlement record that survives upgrades and controls
rendering when a license expires, is revoked or is deactivated.

Verify upload permissions, package shape and compatibility, upgrade and
manifest rollback, conflict with Unified and other section targets,
uninstall, history restore and module-off in isolated PostgreSQL. In
Chromium, upload a synthetic palette, preview it before saving, save it,
compare the affected section with a sibling, and return to inheritance in
both RTL appearances. Verify keyboard focus and actual computed colors.

## Commercial Section release scenario

The existing Repository vendor and installed-site client own commercial
distribution. Add explicit Section-format negotiation to their machine
catalogue and archive download. A client without support must receive
the current catalogue and download behavior for existing products and
must never acquire a Section release by mistake. The ordinary core
compatibility expression cannot stand in for format negotiation.

Negotiation uses `X-Mobocom-Repo-Formats: section-palette-v1` on
`GET /api/repo/v1/catalog`, `GET /api/repo/v1/products/:slug` and
`GET /api/repo/v1/download/:slug/:version`. Responses vary on that header.
Without negotiation, catalogue `latest` and product versions exclude
Section releases, and a direct request for a Section download returns 404.
Clients may continue to browse and download legacy formats over these
same routes. Scope is fixed across all surviving release records for a
product, including staged versions.

Bind the product slug, target, archive version/hash/size, core range and
entitlement mode in a signed Section release claim. Keep the existing
signature and legacy catalogue shape valid for their current consumers.
The vendor derives the target from the validated package and publishes
through its current release reservation, file integrity and audit owner.

The installed site commits the verified claim with its existing package
and Repository receipt before the palette becomes eligible. Keep local ZIP
admission and Repository provenance distinct. Matching archive bytes alone
cannot transfer a Repository receipt to a direct ZIP. Site Studio assignment
still uses the current target and conditional settings writer.

Read entitlement locally during rendering and assignment. The signed site
certificate, confirmed revocation, established offline validity window and
update eligibility retain their separate meanings. A temporary provider
failure keeps the last verified certificate until its validity ends.
Repository disconnect, loss of eligibility and module-off have predictable
fallbacks with the assignment and files retained. Keep expiry and revocation
effects scoped to the new commercial Section contract. Backups and exports
keep their existing owner and access rules.

Exercise old/new clients independently, target and signed artifact
mismatches, free and paid local fixtures, receipt rollback, certificate
expiry and confirmed revocation, temporary transport failure, and browser
inheritance. A test uses synthetic signing keys, sites and data.

## Linked child palettes in Studio

An operator creates a named local child of a selected bundled or installed
Section palette. Store the existing package document with the same target,
one immutable direct parent id and only explicitly entered overrides. A
child cannot serve as a parent. The existing Section resolver reads parent
tokens and any required entitlement before composing the child. Validate
contrast and fallback again when a parent changes. Keep invalid assignments
and package bytes for recovery after reinstall or license renewal.

Installation uses the Packages transaction and strict audit. Assignment
is a separate Studio publish with an existing configuration revision.
Exports retain the parent reference and overrides, without distributing
the parent's palette. Signed releases cannot contain a linked child.
Verify target confinement, duplicate IDs, contrast, normal publication,
parent updates and fallback, repository revocation and renewal, and actual
preview interaction in both appearances.
