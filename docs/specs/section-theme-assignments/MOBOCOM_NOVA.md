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
The public Nova frame defaults to 1216px and shrinks to 92% of the viewport
on smaller displays. The frame width also applies to business directories,
profiles and activity. The homepage copy uses the frame as its reference,
so wide screens leave space for the landscape without squeezing the heading. Rebuild the generated registry after theme CSS edits.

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

## Set the width

With Nova or a Nova child selected, open **Site Studio → Design and colors**
(`/admin/studio`). Use **حداکثر عرض قالب Nova** to choose 1024–1920 CSS
pixels, or select a preset. The slider supports single-pixel steps with
the arrow keys. The preview iframe shows changes before publishing.
Use **پیش‌فرض** for 1216px. Publish to save the selection in the existing
site configuration and its presentation history. Switching themes keeps
the setting dormant. Old documents can omit `novaWidth`.

## Magazine

The journal host selects the Nova edition via the existing composition
registry. It supplies published stories, editorial selections, rail order,
category URLs, search and pagination. Nova renders its own front page,
archive, categories, empty states and search results. The section search
covers the front page when available. Filtered lists keep their query
and category controls. The default article uses a split cover with the
existing text size, navigation, access checks and article content.
Published Builder layouts and explicit post styles retain precedence.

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

## Navigation and search verification, 2026-12-12

The section menu aligns text, icons and quick links on a shared flex row.
Sorting uses a warm selection and a lighter hover. The empty site search
follows the interface direction and typed queries follow their text direction.
Edge checked the local celebrities page at 1240px light and 390px dark.
Measured icon centers matched their link centers with a 9px gap. The
Persian search opened RTL, switched to LTR for Latin text and returned to
RTL on clear. No horizontal overflow or axe violations in the sorting
control were found. Some demo portraits were unavailable locally.

## Section artwork and controls, 2026-12-12

Nova selects a local WebP scene per public section in theme.css. Games,
magazine, cinema, music, software, forum, store, Prompt Master and businesses
each have their own image under public/images/nova. Keep section navigation
and copy in HTML. Update the source stylesheet and regenerate the extension
registry after changing scene routes. The business directory moves its skyline
above the title on small screens. Failed game screenshots are omitted in Nova
without changing the game's link or stored media.

Edge on localhost with PostgreSQL checked all nine openings in light mode at
1440px and dark mode at 390px. No horizontal overflow or axe violations in
the checked opening regions. The journal category stayed open when moving
between the link and its arrow. Both children had transparent backgrounds
inside the single highlighted surface. The shared player changed the label
and accessible name on play and pause with a synthetic silent WAV and a
stubbed history endpoint. A simulated screenshot failure hid the empty game
gallery and left the detail link visible.

TypeScript, architecture and 203 tests passed across the Nova, site,
navigation, media admin, content controls, music dashboard and music
discovery suites. React Doctor found no blocking errors across the three
affected components. Existing suggestions concern the carousel timer and
locale formatting in TrackList. Revert the presentation changes together
with their generated CSS and scene files to roll back. No migration needed.

## Frame and magazine verification, 2026-12-12

On `feat/nova-journal-controls`, TypeScript, architecture and 193 tests
passed across Nova, site, navigation, media admin and content controls.
React Doctor scanned five React files with no blocking errors.
Edge on the local PostgreSQL app checked the article column, archive,
category, empty search and magazine front at 390 and 1440px. The heading
fit on two lines at 1920px with 1024, 1216 and 1650px frame settings.
The Prompt Master dialog centered at 390, 1440 and 1920px and returned
focus after Escape. The business directory and a public profile were
checked locally. An isolated Edge fixture used the actual DesignTab
and PreviewBridge with synthetic settings to exercise keyboard adjustment,
preview updates and reset. No live admin publish or rollback was performed.

## Original redesign verification, 2026-12-12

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
