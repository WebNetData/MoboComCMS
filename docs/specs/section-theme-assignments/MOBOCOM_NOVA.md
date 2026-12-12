# MoboCom Nova

Nova is a built-in parent theme for the public site. A single glass
masthead holds the brand, search, account controls and destination links.
The homepage presents a featured item and recent content in a gallery set
against three lit planes. Its index and counts link to configured public
destinations. It uses the public Header, Home and Footer extension points.

Products, product kinds and prices come from the landing data, as do
magazine cards, recent entertainment titles and public counts. Menu
labels, homepage copy, questions, footer links and the Telegram mini app
use their existing site data. Product previews link to the purchase
page, where the buyer chooses any required options. The header cart
uses the store's actual cart service.

Nova also styles the existing inner pages to suit their content. Store
uses a catalog layout, Music uses a listening and chart layout, Cinema
uses a screening stage, Games pairs gameplay artwork with controls,
Software emphasizes updates and downloads, Magazine uses an editorial
layout, Forum gives priority to categories and conversations, and
Prompt Master keeps the editor and its reference library together.

## Spatial section compositions

Nova registers a lazy server-rendered composition selected by the
existing code theme resolver. The normal landing view passes its current content and
local links to this composition. Other global themes use the original
heading and body. A page selected by the builder still follows its
existing placement rule.

The store separates its shopping aisle and quick destinations. Magazine
uses an editorial masthead above featured photography. Music places the
cover on a circular listening display. Cinema places the poster or
backdrop behind the program information. Games layers cover artwork at
an angle. Software presents an app window with a row of shortcuts.
The forum gives its activity counts their own column. Prompt Master
uses a framed preview alongside the studio entry points. The public
route continues to supply the content and controls.

Spatial lighting responds to a fine pointer within the stage and stops
when the pointer leaves. A bounded reflective edge uses Nova's existing
filter when supported. Mobile stacks the content and visual planes in
document order. Reduced motion stops the light. Increased contrast and
reduced transparency select a solid control surface. The shared reading
frame keeps the 1240px maximum.

References include [Spatial Design](https://ruleskill.com/skills/sickn33/spatial-design)
and the [Liquid Glass design guide](https://liquidglassdesign.com/what-is-liquid-glass).

In the preceding Nova release, local Edge checked the eight section
landings at 390px and 1440px. Scoped
accessibility checks passed for the store, forum and Prompt Master. A
mouse movement on the desktop storefront activated the spatial light.
The shared shell checks covered the desktop mega menu, mobile drawer,
navigation search, nested store categories, Escape and focus restoration.
Scoped accessibility checks passed for the desktop menu and footer.
TypeScript, architecture, source checks, scoped React Doctor and
all 29 navigation tests passed against the worktree. The combined
site and navigation run passed 50 of 52 assertions. The two failures
are in the unchanged translation direction and scope checks. The
active theme was verified against local PostgreSQL.

The magazine article check measured a 1144px reading area within the
1240px frame at a 1920px viewport. At 390px, the article text filled the
358.8px frame. The desktop footer link returned the view to the top.

## Enable Nova

1. Build the application with the generated extension registries.
2. In **Site Studio → Design**, choose **MoboCom Nova** as the site theme.
3. Use **Publish changes** to apply that selection. To roll back, reselect
   the previous site theme and publish.

Manage the header and footer links in the existing menu editor and the
homepage sections in Site Studio. The footer uses the site's brand,
contact settings, newsletter and trust seals. The public homepage gets
products, articles, and media through the existing landing data and
honors the configured section order and module visibility. A published
Builder document keeps the platform's existing priority over the theme's
homepage renderer.

The masthead presents visible main sections as shortcuts with a
current-section indicator. When a main section is absent, the first
eligible custom entries in menu order fill the available shortcut slots.
**Site menu** opens the complete public menu
with a group rail, a scrollable link grid and local search by label,
description, parent or address. Mobile uses the same tree with collapsible
groups and the same search. Lightweight section shortcuts use each
configured dropdown or mega menu.

In **Admin → Menus → Header menu**, add a link or group, organize and
order its descendants, choose an icon and optional description, and set
the desired two-, three- or four-column group layout. Use `#` for a
group with children and no destination. The existing editor supports
120 entries across five levels. Automatic public pages join the menu
after the configured entries. Section-owned bars keep
their categories, search, overflow and visibility from **Admin → Menus**
(`/admin/menus`). Nova styles the existing bars in the public shell.
Persian copy uses the locally bundled Vazirmatn. Left-to-right pages
prefer the bundled Inter with Vazirmatn available for Persian glyphs.

The desktop header places global search between the brand and account
controls. The full mega menu has a vertical group selector alongside its
link grid and a search field in its title bar. Shortcut mega menus give their group a dedicated
panel and use the column count from the menu editor. On mobile, search
stays visible while the menu scrolls. A section's own bar puts all its
categories and quick links behind a single disclosure, with each category
expandable inside it.

The footer groups the main store, entertainment and resource links
alongside the site identity. Links explicitly saved in the footer menu
can include descendants. The newsletter has its own row, followed by
trust seals and a link back to the top of the page.

## Gallery redesign verification

TypeScript passed with a client generated from the current PostgreSQL
schema. Architecture boundaries, React Doctor for Nova, generated CSS
parity and 52 navigation and site assertions passed.

Local Edge rendered the homepage, shared chrome and eight pavilion
components with fixture content at 320px, 390px, 960px and 1440px.
The layouts covered right-to-left and left-to-right text, light and dark
surfaces, and reduced motion. Scoped axe checks covered the homepage
stage at all four widths and all eight pavilions at 390px and 1440px.

The local PostgreSQL read confirmed Nova was active. During the live
browser run the local app returned a server error on the homepage and
timed out on store and magazine. The application logs show PostgreSQL
connection pool timeouts, and WSL reported a container connection
timeout. Live interaction checks and detail-route verification remain open.

## Create a child

Use the Design tab's palette or theme JSON import. Set the child theme's
`extends` field to `mobocom-nova` for the same Header, Home and Footer.
Give the child a distinct ID and include both dark and light palettes.
Here is a minimal theme JSON document suitable for that importer.

```json
{
  "id": "nova-studio-blue",
  "name": "Nova Studio Blue",
  "description": "A MoboCom Nova child with a cooler palette.",
  "version": "1.0.0",
  "extends": "mobocom-nova",
  "radius": 18,
  "colors": {
    "background": "#0a1120",
    "surface": "#141f33",
    "accent": "#8bd5ff",
    "text": "#f0f5ff",
    "muted": "#a7b8d2",
    "border": "#31445d"
  },
  "lightColors": {
    "background": "#f3f8ff",
    "surface": "#ffffff",
    "accent": "#1852b1",
    "text": "#101d35",
    "muted": "#4c5f7c",
    "border": "#d2def0"
  }
}
```

The parent renderer lives in `src/themes/code/mobocom-nova`. Its CSS
uses the platform's semantic palette, logical directions and reduced
motion preference. [Theme authoring](../../THEMES.md) covers the trusted
source and package workflow.

## Pointer motion

The homepage draws the demo's constellation on a decorative canvas.
Nearby points move away from the mouse, while short links connect nearby
points. The featured stack and product cards tilt, category and
entertainment cards follow the pointer with a spotlight, and the hero's
primary label moves inside its fixed click target.

The canvas has a bounded backing resolution. Pointer movement shares one
animation frame per update. The field stops when idle, outside the
viewport, or in a hidden tab. Touch and reduced-motion visitors see the
static background and can use the same controls.

## Interior frame and glass

The public frame uses the demo's 1240px maximum and 92% fluid width.
The masthead, footer, section navigation and single-post shell share it.
The default journal text fills the reading area beside the desktop
action rail and uses the full article frame on mobile. Custom article
builders retain their selected block widths
inside the enclosing Nova frame. Media and storefront templates keep
their own layouts and use the shared frame wherever they need a full row.

The masthead, section bars and article breadcrumb catch a pointer-led
edge reflection. Supported browsers can apply an SVG displacement map to
the small navigation rim. Background diffusion is confined to the chrome.
Reduced motion removes the moving highlight, and reduced transparency or
increased contrast selects an opaque surface. [Liquid Glass design guide](https://liquidglassdesign.com/what-is-liquid-glass).

On the existing Docker and PostgreSQL development installation, Edge
measured the previous article at 1800px on a 1920px screen. The current
article frame and chrome are 1240px and the text uses 1144px. On a
390px screen the frame and text both measure approximately 359px. The eight public section
landings and their navigation matched the frame. Browser checks also
covered the reflective edge, reduced motion, increased contrast, both
palettes, left-to-right header use and scoped axe checks. Nova was already
active in the local database before the checks.

## Liquid Glass finish and search

The public theme shares a glass rim, tinted highlights and surface depth
across the navigation, homepage showcase, section cards, actions and footer.
Line icons replace the homepage's decorative emoji. Reading and search
results keep dense, legible surfaces within the same palette.

Nova opens global search in a native viewport dialog from the shared
search component. The search field, scrollable suggestions and full results
action use the same search service. A closed or superseded request cannot
replace a newer query. Touch layouts keep the field near the top of the
viewport and keyboard users can select a result without leaving the field.

Local Edge checked the search sheet at 1440 × 900 and 320 × 570, including
keyboard scrolling, focus, selection, dismissal, empty suggestions and
network-error feedback. The long-list fixture kept the full results
control in view. The local search endpoint returned six suggestions for
a router query. Scoped axe checks covered the sheet, masthead, footer,
membership panel and three homepage section groups. The standalone
support control moves below the footer on short mobile viewports.
The final article pass measured the outer footer against the masthead,
section bar and article frame at 1920px and 390px. Its content has separate
internal padding. The section surfaces use a shared rim and highlight
with tints drawn from each section. Store filters, music queues and
track details, cinema controls, game covers, software releases, journal
cards, forum widgets, and the Prompt Master studio and library each apply
that material to their own layouts.

## Verification

The generated extension catalog, render registries and styles matched
the source. TypeScript, source imports, architecture boundaries, the
site theme cases and the package suite passed. The child example passed
the Studio validator and resolved Nova’s renderer with its own palette.

Nova was selected temporarily in the existing local Docker application
backed by PostgreSQL. Edge checked the Persian light and dark layouts
at 320, 390 and 1440 pixels, including search, keyboard dismissal and
focus restoration, cart loading through the Store API, product-kind
filtering and quick view on the public catalog, and FAQ disclosure.
The layout also mirrored under the application’s English language
preference at 1024 pixels. Scoped axe checks passed for the homepage,
shared chrome and mobile menu. The eight public section routes returned
successful responses and rendered in the same Nova runtime. Screenshots
use existing development records and some external image requests were
blocked by the browser fixture. The regular site theme was restored
after verification.

The pointer pass checked actual canvas pixels, motion on both sides of
the hero, product quick view, card spotlight, idle and offscreen behavior,
live changes to reduced-motion settings, and the touch fallback.

Edge checked keyboard focus, pointer dismissal, global search, all eight
section bars, and the responsive drawer. The mega menu passed scoped axe
checks on both palettes. A left-to-right test followed a link after an
unrelated carousel scroll. A temporary 120-entry fixture in the existing
development database exercised four-column groups, a fifth-level link,
external destinations, hidden branches and normalized Persian search.
The original menu was restored after the fixture. The focused navigation
suite, TypeScript, source and architecture checks, and React Doctor passed.
