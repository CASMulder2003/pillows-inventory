# Pillows catalogue - Amsterdam review prototype

The complete React prototype for reviewing the catalogue with the hotel team. This project is separate from the learning project at `/home/chris/projects/pillows-catalogue`.

## Run and check

```bash
nvm use
npm ci
npm run dev -- --port 5174
npm test
npm run build
```

For the GitHub Pages repository path, build with `npm run build -- --base=/pillows-inventory/`. Keep asset references relative or use `import.meta.env.BASE_URL` so the same app works locally and under that path.

## Amsterdam drawing provenance

Amsterdam opens on the ground floor. Its map is a simplified trace of eight supplied Office Winhov construction drawings for Pillows MK61, dated 2020-2022:

| Level | Drawing | Revision date | Numbered guest rooms |
| --- | --- | --- | ---: |
| Basement | 2200 UO 018 | 2022-05-19 | 0 |
| Lower ground | 2200 UO 019 | 2022-05-19 | 13 |
| Ground floor | 2200 UO 020 | 2022-01-26 | 27 |
| Mezzanine | 2200 UO 020E | 2021-07-08 | 7 |
| First floor | 2200 UO 021 | 2021-09-15 | 15 |
| Second floor | 2200 UO 022 | 2022-05-19 | 23 |
| Third floor | 2200 UO 023 | 2022-04-20 | 3 |
| Roof | 2200 UO 024 | 2020-10-08 | 0 |

The 88 numbered guest rooms are a count derived from these drawings, not a verified current hotel inventory. Room numbers are preserved independently of floor names, including gaps in the numbering. Guest-room envelopes include their bathrooms; furniture, bathroom partitions, dimensions and technical annotations are omitted from the simplified map.

Corridors, stairs, lifts and labelled service spaces follow the drawings. Unlabelled spaces and unresolved source annotations carry review notes rather than invented specifications. Roof zones describe the drawn surfaces and provide context; they do not imply occupied rooms, guest access or accessible terraces. The original source PDFs are not included in the public application bundle.

The hotel team should confirm current boundaries, uses and operational names against the supplied drawing revisions. Other hotels still use illustrative layouts.

## Amsterdam inventory review

Open the published Amsterdam snapshot with the separate access code or its text file. The browser decrypts the review locally. The public demo option uses sample data. Both modes can also open a saved copy in Account → Settings → Open inventory file. A portable review HTML file opens directly in a browser. The reader reads only the JSON from imported files. The Excel workbook requires separate, private preparation.

An Amsterdam file replaces the sample catalogue, counts, issues and history for that hotel. A suggested object has a null quantity until counted. A provisional finish needs confirmation. Drawing area is separate from painted surface area. The whole hotel catalogue includes unplaced specifications. Floor and selection totals include only linked records. Use the Interior list filter to see source groups and open a specification for its worksheet row references.

Use **Save a copy** on Overview or Settings before reloading or closing. The standalone app saves another HTML file. The hosted app saves JSON for reopening in Settings. A copy contains unencrypted private data, photos and an edit history. Store it separately from this public repository and share it only with authorised reviewers. Changes in separate copies do not sync. Appearance preferences are device-local. Logging out of the hosted version reloads the access screen.

### Updating the published snapshot

Run the following locally with the source and a fresh code file in a private folder outside the repository.

```bash
node scripts/prepare-review.mjs /private/review.html /private/Amsterdam-access.txt
npm test
npm run build -- --base=/pillows-inventory/
```

Only commit the encrypted `src/data/amsterdam.bin` for a data update. Each run generates a fresh random AES-GCM key. Keep the new code private and distribute it separately to authorised reviewers. Anyone holding a code can decrypt the corresponding snapshot, including older versions in Git history. Changing the code cannot revoke access to earlier copies. The site has no user accounts or per-person permissions.

## Code organisation

- `src/App.jsx` assembles providers and the current screen. `src/app/` owns shared state, navigation and preferences.
- `src/pages/`, `src/components/` and `src/changes/` hold screens, reused controls and editing forms. `src/media/` handles optional photos.
- `src/data/amsterdam-{lower,ground,upper}.json` holds traced geometry and source metadata. `src/data/amsterdam.js` adapts it into map shapes, hotel levels and sample space records. `amsterdam-display.json` contains generated presentation outlines; it does not replace the original traces.
- `src/data/fixtures.js` supplies the remaining sample data. `src/data/inventory.js` owns inventory changes and totals, with its checks alongside it.
- `src/map/` provides the shared renderer, camera and draggable minimap. Hotel geometry is data; interaction code is reused across floors. The three stylesheets cover shared styling, catalogue screens and floor plans.

When updating a drawing, change its geometry data and provenance together, preserve stable space IDs where the same physical space remains, and retain uncertainty notes. Review the simplified shape against the source, then run the build and inventory checks. Check floor switching, search, individual-space opening and selection totals before publishing a new review version.

## Regenerating map outlines

After editing the traced geometry, run from the repository root:

```bash
python3 -m venv .venv-map
.venv-map/bin/pip install Shapely==2.1.2
.venv-map/bin/python scripts/generate-map-display.py
.venv-map/bin/python scripts/generate-map-display.py --check
```

Python and Shapely are needed only when regenerating these data, never by the browser or deployment. Commit the generated `src/data/amsterdam-display.json` with the trace changes; `npm test` detects stale source data. The generator joins narrow partition gaps, adds a consistent six-coordinate-unit display perimeter, and normalises enclosed lift/shaft gaps where there is room to do so. Lower roofs remain context. Edge-adjacent shafts retain their source holes to avoid cutting narrow corridors. This is a visual simplification, not a wall-thickness measurement; source room boundaries and recorded areas remain unchanged.

## Publishing

This standalone prototype is published from `main` in
https://github.com/CASMulder2003/pillows-inventory. The original learning project
is separate and is not modified by this repository.

The Pages workflow uses the pinned Node version and lockfile, runs the tests,
builds with `/pillows-inventory/` as its base path, and publishes the `dist/`
artifact. In repository Settings > Pages, the source must be GitHub Actions.
The expected address after a successful deployment is
https://casmulder2003.github.io/pillows-inventory/.

Run `npm test` and `npm run build -- --base=/pillows-inventory/` before pushing.
To undo a published change, revert its commit and push the revert; avoid force
pushing. The repository and demo are public. Do not add original architectural
PDFs, interior schedules, personal details or real supplier contact information.

The static demo has no shared database or real account authentication. Only explicit review exports retain changes and photos after the tab closes.
