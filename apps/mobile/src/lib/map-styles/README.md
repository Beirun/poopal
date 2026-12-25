# Map styles

`roadmap-light.json` and `roadmap-dark.json` are the light and dark styles from
[openstreetmap-style](https://github.com/Beirun/openstreetmap-style), copied at commit
`78103485019dbc2b7d319df57d0d87c4070f41a9`. Their icon sheets are in `apps/mobile/public/map/sprites/`.
`NOTICE` and `LICENSE` come from the same commit and list the credits the style's CC BY 4.0 design requires.

The files are copied unchanged. `src/lib/map-style.ts` makes two changes when the app loads: it points each
style's `sprite` at the app's own copy of the icons, so nothing is fetched from GitHub, and it starts the two
building layers at zoom 15. Below that they have the land's color and cannot be seen, but drawing them cut
the map's frame rate from about 40 to about 21 with 5,000 toilets (SC-008). The tiles and fonts still come from
OpenFreeMap (`https://tiles.openfreemap.org`).

To update: copy the two styles and the eight files in the upstream `sprites/` folder from a newer commit, put
that commit here, and check the map in light and dark (`tests/e2e/map-clean.spec.ts` and a look in the app).
