# MoboCom Nova

Nova is a built-in parent theme for the public site. Its home renderer
keeps the supplied HTML demo's floating navigation, orbit hero,
statistics strip, bento directory, product rail, entertainment band,
magazine cards, FAQ, and footer. The theme uses the public Header, Home
and Footer extension points.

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

The desktop header centers global search above the shortcuts. The mega
menu places its own search in the title bar and highlights the current
page and selected group. On mobile, search stays visible while the menu
list scrolls, with appearance and account controls in the drawer footer.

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
