# Page builder destination coverage

The 85 rows follow `DESIGN_DESTINATIONS` from `src/modules/site/domain/page-destinations.ts`.
The URL column uses the built-in routes before site-specific aliases.
A directory used to discover a sample can differ from the actual page.
A slash in the module column separates the owning modules. The registry and
the active page permission checks determine who can publish.

Each evidence name expands to `var/studio-<name>.json` in the local review
checkout. The observations cover publication and withdrawal on different
candidates. See the [capability matrix](PRO_CAPABILITY_MATRIX.md) for dates,
rule types, nonmatches and gaps. Archive evidence used scoped conditions.
The member cases used separate signed-in users. A future release needs
its own current-candidate evidence.

| Destination | Route or selector | Owning module | Local evidence |
| --- | --- | --- | --- |
| `home` | `/` | Core | public-landings |
| `blog` | `/blog` | journal | public-landings |
| `shop` | `/products` | store | public-landings |
| `music` | `/music` | music | public-landings |
| `cinema` | `/cinema` | cinema | public-landings |
| `games` | `/games` | games | public-landings |
| `software` | `/software` | software | public-landings |
| `forum` | `/forum` | forum | public-landings |
| `vip` | `/vip` | membership | public-landings |
| `feed` | `/feed` | community | public-directories |
| `people` | `/people` | community | public-directories |
| `businesses` | `/businesses` | businesses | public-directories |
| `prompts` | `/prompts` | prompt-master | public-directories |
| `celebrities` | `/celebrities` | cinema/music | public-directories |
| `studios` | `/studios` | games/software | public-directories |
| `frame-single-post` | `/blog/[slug]` | journal | public-item-category |
| `frame-single-product` | `/products/[slug]` | store | public-item-category |
| `frame-archive` | `/blog?page=1 or /products?sort=cheap` | journal/store | archive-precedence |
| `frame-archive-blog` | `/blog?page=1` | journal | archive-precedence |
| `frame-archive-shop` | `/products?sort=cheap` | store | archive-precedence |
| `frame-search` | `/search` | search | protected-search |
| `frame-not-found` | `unmatched URL (404)` | Core | protected-search |
| `surface-dashboard` | `/dashboard` | member dashboard | public-members |
| `surface-account` | `/dashboard/profile` | identity | public-members |
| `surface-music-history` | `/music/history` | music and signed-in owner | media-history |
| `surface-cinema-history` | `/cinema/history` | cinema and signed-in owner | media-history |
| `surface-content-page` | `/p/[slug]` | CMS | clock-copy-guest |
| `surface-member-profile` | `/u/[username]` | community and identity | member-profile |
| `surface-community-post` | `/feed/p/[id]` | community | post-prompt |
| `surface-prompt-template` | `/prompts/templates/[slug]` | prompt-master | post-prompt |
| `surface-business-profile` | `/businesses/[slug]` | businesses | business-surfaces |
| `surface-business-activity` | `/businesses/activity` | businesses and signed-in owner | business-surfaces |
| `surface-celebrity` | `/celebrities/[slug]` | cinema/music | public-profile-precedence |
| `surface-studio` | `/studios/[id]` | games/software | public-profile-precedence |
| `surface-studio-reviews` | `/studios/[id]/reviews` | games/software | public-profile-precedence |
| `surface-movie` | `/cinema/[slug] (movie)` | cinema | public-media-precedence |
| `surface-series` | `/cinema/[slug] (series)` | cinema | public-media-precedence |
| `surface-track` | `/music/track/[slug]` | music | public-media-precedence |
| `surface-album` | `/music/album/[slug]` | music | public-media-precedence |
| `surface-game` | `/games/[slug]` | games | public-media-precedence |
| `surface-software` | `/software/[slug]` | software | public-media-precedence |
| `surface-browse-cinema-category` | `/cinema/category/[...slug]` | cinema | public-scopes |
| `surface-browse-music-category` | `/music/category/[...slug]` | music | public-scopes |
| `surface-browse-music-languages` | `/music/language` | music | public-media-directories |
| `surface-browse-music-language` | `/music/language/[...slug]` | music | public-scopes |
| `surface-browse-games-category` | `/games/category/[...slug]` | games | public-scopes |
| `surface-browse-software-category` | `/software/category/[...slug]` | software | public-scopes |
| `surface-browse-cinema` | `/cinema/browse` | cinema | public-media-directories |
| `surface-browse-movie` | `/cinema/browse?kind=MOVIE` | cinema | public-media-directories |
| `surface-browse-series` | `/cinema/browse?kind=SERIES` | cinema | public-media-directories |
| `surface-browse-games` | `/games/browse` | games | public-media-directories |
| `surface-browse-music` | `/music/browse` | music | public-media-directories |
| `surface-browse-software` | `/software/browse` | software | public-media-directories |
| `surface-browse-music-albums` | `/music/albums` | music | public-media-directories |
| `surface-browse-music-playlists` | `/music/playlists` | music | public-media-directories |
| `surface-browse-music-playlist` | `/music/playlist/[slug]` | music | public-scopes |
| `surface-browse-software-releases` | `/software/releases` | software | public-media-directories |
| `surface-browse-software-release` | `/software/[slug]/releases/[id]` | software | version-browser |
| `surface-browse-games-calendar` | `/games/calendar` | games | public-media-directories |
| `surface-browse-games-top` | `/games/top` | games | public-media-directories |
| `surface-browse-games-franchises` | `/games/franchises` | games | public-media-directories |
| `surface-browse-games-franchise` | `/games/franchise/[slug]` | games | public-scopes |
| `surface-browse-episodes-calendar` | `/cinema/calendar` | cinema | public-media-directories |
| `surface-browse-films-calendar` | `/cinema/calendar?kind=films` | cinema | public-media-directories |
| `surface-browse-forum-users` | `/forum/users` | forum | public-forum-directories |
| `surface-browse-forum-categories` | `/forum/categories` | forum | public-forum-directories |
| `surface-browse-forum-leaderboard` | `/forum/leaderboard` | forum | public-forum-directories |
| `surface-browse-forum-badges` | `/forum/badges` | forum | public-forum-directories |
| `surface-browse-forum-clubs` | `/forum/clubs` | forum | public-forum-directories |
| `surface-browse-forum-search` | `/forum/search` | forum | public-forum-directories |
| `surface-browse-forum-activity` | `/forum/activity` | forum | public-forum-directories |
| `surface-browse-forum-groups` | `/forum/g` | forum | public-forum-directories |
| `surface-browse-forum-staff` | `/forum/staff` | forum | public-forum-directories |
| `surface-browse-forum-category` | `/forum/c/[slug]` | forum | public-scopes |
| `surface-browse-forum-tag` | `/forum/tag/[tag]` | forum | public-scopes |
| `surface-browse-forum-badge` | `/forum/badges/[slug]` | forum | forum-verified |
| `surface-browse-forum-group` | `/forum/g/[slug]` | forum | forum-verified |
| `surface-browse-forum-topic` | `/forum/t/[id]` | forum | forum-topics |
| `surface-browse-forum-game` | `/forum/related/game/[id]` | forum | related-archives |
| `surface-browse-forum-software` | `/forum/related/software/[id]` | forum | related-archives |
| `surface-browse-forum-studio` | `/forum/related/studio/[id]` | forum | related-archives |
| `surface-browse-forum-latest` | `/forum/latest` | forum | public-forum-directories |
| `surface-browse-forum-top` | `/forum/top` | forum | public-forum-directories |
| `surface-browse-forum-unanswered` | `/forum/unanswered` | forum | public-forum-directories |
| `surface-browse-forum-solved` | `/forum/solved` | forum | public-forum-directories |
