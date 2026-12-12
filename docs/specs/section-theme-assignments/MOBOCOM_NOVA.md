# MoboCom Nova

Nova is a built-in parent theme for the public site. Its night landscape,
peach highlights and compact navigation belong to the theme. The site
supplies the brand, home copy, destinations, product prices, articles,
media, discussion links and module visibility.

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

## Header and footer

The desktop header pairs up to five shortcuts with a searchable section
directory. The directory initially lists every group. Selecting a group
shows its children. The mobile drawer uses the same filtered menu tree.
Site search has its own centered dialog. Escape returns focus to the
trigger. The footer groups destinations by task, with contact, newsletter,
trust seals and a back-to-top link when available.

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

## Homepage and section layouts

The homepage renders the enabled hero first. With the hero disabled the
site name provides the heading. The remaining enabled collections use
Site Studio order. Features can incorporate the configured purchase steps.
The product shelf supports physical and digital filters, quick view and
the canonical product page. Its dialog uses native focus management.
Missing covers have a graphic fallback. The host still owns uploaded media.

The two original layers in `public/images/nova` total 151,730 bytes.
The pointer shifts the sky and foreground in opposite directions and
resets them on exit. Touch and reduced motion skip this effect. The
landscape mirrors for left-to-right reading. Section artwork and titles
stay in the normal reading direction.

The existing section-composition registry resolves the active theme.
The host supplies the heading contract, optional lead, intro and content.
Nova preserves module-owned controls, search, filters, actions and data.
Only the public Nova frame uses the 1216px maximum, with narrower gutters
on mobile. Rebuild the generated registry after theme CSS edits.

| Section | Layout |
| --- | --- |
| Store | Shopping bag illustration, category links and paired shop entrances |
| Magazine | Editorial masthead, featured article, reading list and full reading column |
| Music | Record sleeve, playback controls and responsive queue |
| Cinema | Filmstrip, featured title, watch links and schedule |
| Games | Arcade navigation, game spotlight and carousel |
| Software | Layered icon, publisher links and release list |
| Forum | Topic action, counters and category groups |
| Prompt Master | Layered print, shortcuts and studio workspace |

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

## Local verification, 2026-12-12

The branch `feat/nova-atelier` uses the existing development site with
PostgreSQL and Nova enabled. Run `node --test scripts/nova-theme.test.cjs scripts/navigation.test.cjs scripts/site.test.cjs`
for renderer, navigation, generated CSS, assets and site contracts.
These 55 checks, the scoped TypeScript check and the architecture check
passed. React Doctor found no blocking errors in ten changed React files.
Three complexity warnings and the host's required theme export remain.

Edge opened the homepage and eight landing pages at 390px and 1440px.
Eight desktop detail pages were checked using the actual content links.
The menu, search centering, keyboard focus, product preview and filters
were exercised. Separate synthetic fixtures covered 320px and 960px
in English and 390px and 1440px in Persian. Axe coverage was scoped to
the new opening regions and selected home surfaces.

Some local demo URLs lack image files. External requests were excluded
from the preview. A changing article view counter produced a hydration
warning in the existing post facts component during a repeat visit.
This work does not change counters or storage. Production, every custom
builder configuration, and signed-in purchase flows were outside this check.
