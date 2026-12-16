# Seeding data and database content

## Index

- [Overview](#overview)

1. [Seeding files (`app-initial-data/`)](#1-seeding-files-app-initial-data)
   - [Summary](#summary)
   - [`regions.json`](#regionsjson)
   - [`categories.json`](#categoriesjson)
   - [`indicators.json`](#indicatorsjson)
   - [`locations.json`](#locationsjson)
   - [`indicator-data.json`](#indicator-datajson)
   - [Hand-edited files and `data:export`](#hand-edited-files-and-dataexport)
2. [Tables managed in the CMS (not seeded)](#2-tables-managed-in-the-cms-not-seeded)
   - [`layers`](#layers-layersts)
   - [`landscapes`](#landscapes-landscapests)
   - [`faqs`](#faqs-faqsts)
   - [`media`](#media-mediats)
   - [`users`](#users-usersts)
3. [Running a seed](#3-running-a-seed)
   - [What the seed does](#what-the-seed-does)
   - [How to run it](#how-to-run-it)
   - [Before seeding](#before-seeding)
   - [Checks](#checks)
   - [Update logic](#update-logic)
   - [Orphans: rows removed from the files](#orphans-rows-removed-from-the-files)
   - [After seeding](#after-seeding)
   - [Typical workflows](#typical-workflows)

## Overview

How the platform's database (Payload CMS on PostgreSQL) gets its content: the seeding files in [`app-initial-data/`](../../app-initial-data), the notebooks that produce them, the tables edited in the CMS instead, and how a seed is run.

Content reaches the database in one of two ways: from the seeding files, or through the CMS. Each table (e.g. `regions`, `locations`, `categories`) gets its content in only one of these ways: it is either **seeded** or **editable in the CMS**, never both. This keeps a single source of truth for each type of content and avoids conflicts between the seed and manual edits. Content that editors change often (like layers and landscapes) lives in the CMS, while large volumes of static data that rarely change (like locations or indicator data) are seeded from the JSON files.

| Content | Tables | Source of truth | How it gets into the database |
| --- | --- | --- | --- |
| **Seeded** (read-only in the CMS) | `regions`, `locations`, `categories`, `indicators`, `indicator_data` (and their `_locales` / `_rels` tables) | The JSON files of `app-initial-data/` | `pnpm data:seed:<env>` ([`app/scripts/seed.ts`](../../app/scripts/seed.ts)) |
| **Editable** in the CMS | `layers`, `landscapes`, `faqs`, `media`, `users` (and their `_locales` / `_rels` / sub-tables) | The database itself | Edited in the CMS admin (`/admin`). Never seeded. For local work, restore a staging backup |

---

## 1. Seeding files (`app-initial-data/`)

The five JSON files are stored with **Git LFS** (see [`.gitattributes`](../../.gitattributes)). If a file shows as a short text pointer instead of JSON, run `git lfs pull`.

Common conventions for all files:

- Each file is a JSON array of records, formatted like `JSON.stringify(data, null, 2)` (the notebooks write with `indent=2, ensure_ascii=False` to keep the same formatting and avoid noisy diffs).
- **Translations**: the English values sit at the top level of the record, other locales in a `locale` block (`"locale": { "fr": { "name": "…" } }`). Any field may be left out of a locale; Payload then falls back to English when reading. Records without translations don't need a `locale` block. The supported locales come from [`app/src/i18n/routing.ts`](../../app/src/i18n/routing.ts).
- **IDs carry their region** (WM-100): `{region}-{slug}` for categories and indicators, `{region}_{type}_{code}` for locations (with `_` as separator). The seed rejects IDs without the prefix.
- **Covers** (regions, categories) are the `filename` of an image already uploaded to the CMS `media` collection, not an ID.
- Rich-text fields (`description`, `widget` of indicators) are **Lexical JSON** (the editor format of Payload).

The schemas of every file are in [`app/scripts/seed/files.ts`](../../app/scripts/seed/files.ts) (zod); that file is the reference if this document and the code ever disagree.

### Summary

| File | Records (Dec 2026) | Table(s) | Produced by |
| --- | --- | --- | --- |
| `regions.json` | 3 (`sahel`, `europe`, `other`) | `regions`, `regions_locales` | By hand (no notebook) |
| `categories.json` | 7 | `categories`, `categories_locales`, `categories_rels` (default indicators) | By hand (no notebook) |
| `indicators.json` | 20 | `indicators`, `indicators_locales` | By hand (no notebook) |
| `locations.json` | 46,772 (~230 MB) | `locations`, `locations_locales` | Notebooks [`05`](../notebooks/05_locations_preparation.ipynb) (Sahel) and [`05b`](../notebooks/05b_europe_locations_preparations.ipynb) (Europe) |
| `indicator-data.json` | 93,657 (~70 MB) | `indicator_data` | Notebooks [`06a`](../notebooks/06a_mitigation_data_preparation.ipynb), [`06b`](../notebooks/06b_costs_data_preparation.ipynb), [`07a_UPDATED`](../notebooks/07a_UPDATED_wetlands_inventory_data.ipynb), [`07b`](../notebooks/07b_wetlands_ramsar_data.ipynb), [`07c`](../notebooks/07c_europe_wetlands_atlas_data.ipynb), [`08`](../notebooks/08_ndp_data.ipynb) |

### `regions.json`

The regions users can explore. Each published region needs exactly one location of type `global`. The `other` region is unpublished and has no locations: it holds the landscapes outside every published region (WM-118), which still appear on the global map.

```json
{
  "id": "europe",
  "name": "Europe",
  "description": null,
  "introTitle": "Discover Europe wetlands",
  "introDescription": "Dive into different topics that define these unique ecosystems and uncover their significant impact on our environment.",
  "cover": "europe_wetland.jpg",
  "color": "#d6a100",
  "order": 1,
  "published": true,
  "locale": {
    "fr": {
      "name": "Europe",
      "introTitle": "Découvrir les zones humides d'Europe",
      "introDescription": "Plongez au cœur des différents sujets qui définissent ces écosystèmes uniques…"
    }
  }
}
```

| Field | Notes |
| --- | --- |
| `id` | Region slug. Used as prefix by every other ID |
| `name`, `description`, `introTitle`, `introDescription` | Localized. `description` may be `null` |
| `cover` | Media `filename`, or `null` |
| `color` | Hex color `#RRGGBB` |
| `order` | Integer ≥ 0, display order |
| `published` | Unpublished regions are hidden and must have no locations |

### `categories.json`

The topics of a region (the panel on the map page). Current categories: `sahel-climate-mitigation-potential`, `sahel-wetlands-ramsar`, `sahel-wetlands-typology`, `sahel-nature-dependant-people`, `europe-wetlands-ramsar`, `europe-wetlands-typology` and the hidden `other-other`.

```json
{
  "id": "sahel-climate-mitigation-potential",
  "name": "Climate Mitigation Potential",
  "description": "Explore the potential of wetlands and related ecosystems for climate change mitigation…",
  "region": "sahel",
  "cover": "climate_mitigation.avif",
  "order": 1,
  "published": true,
  "defaultIndicators": [
    "sahel-wetlands-mitigation-potential",
    "sahel-wetlands-ecosystems-typology"
  ],
  "locale": {
    "fr": {
      "name": "Potentiel d'atténuation climatique",
      "description": "Explorez le potentiel des zones humides…"
    }
  }
}
```

| Field | Notes |
| --- | --- |
| `id` | `{region}-{slug}` |
| `name`, `description` | Localized. Names must be unique within a region |
| `region` | ID of a region in `regions.json` |
| `cover` | Media `filename`, or `null` |
| `order`, `published` | As in regions |
| `defaultIndicators` | Ordered list of indicator IDs activated when the category is opened. They must belong to this category. Stored in `categories_rels` (`path = 'defaultIndicators'`) |

### `indicators.json`

The indicators (widgets and/or map layers) of each category. An indicator may have chart data in `indicator-data.json`, map layers in the CMS `layers` table, or both. For instance `sahel-peatlands` or `europe-floodplains` only have a layer, while `sahel-wetland-types-get` has both.

```json
{
  "id": "sahel-wetland-types-ramsar",
  "name": "Ramsar Wetland Categories",
  "unit": null,
  "description": { "root": { "type": "root", "children": [ … ] } },
  "category": "sahel-wetlands-ramsar",
  "widget": {
    "root": {
      "type": "root",
      "children": [
        {
          "type": "paragraph",
          "children": [{ "type": "text", "text": "The distribution of wetlands by broad wetland category.", … }]
        }
      ]
    }
  },
  "labels": {
    "inland": "Inland wetland",
    "coastal": "Coastal wetland",
    "manmade": "Man-made wetland"
  },
  "order": 1,
  "locale": {
    "fr": { "name": "…", "description": { … }, "widget": { … }, "labels": { … } }
  }
}
```

| Field | Notes |
| --- | --- |
| `id` | `{region}-{slug}`, where the region is the one of its category |
| `name` | Localized |
| `unit` | Localized, may be `null` |
| `description` | Localized Lexical JSON shown in the info button, or `null` |
| `widget` | Localized Lexical JSON shown above the chart, or `null` |
| `labels` | Localized map from the `label` keys of the indicator data to display text, or `null`. The labels live here, not in the indicator data |
| `category` | ID of a category in `categories.json` |
| `order` | Integer ≥ 0 |

### `locations.json`

The geographic areas users can select (search box and map), with their geometry, which is used to zoom and to filter. Distribution today:

| Region | `global` | `admin_region` (countries) | `hydro_basin` | `wdpa` (protected areas) |
| --- | --- | --- | --- | --- |
| `sahel` | 1 | 26 | 17 | 2,024 |
| `europe` | 1 | 39 | 187 | 44,477 |

```json
{
  "id": "europe_adminregion_alb",
  "name": "Albania",
  "region": "europe",
  "code": "ALB",
  "geometry": { "type": "Polygon", "coordinates": [[[19.37, 41.85], …]] },
  "bbox": [19.0901, 39.6404, 21.0567, 42.6607],
  "type": "admin_region",
  "parent": null,
  "locale": { "fr": { "name": "Albanie" } }
}
```

| Field | Notes |
| --- | --- |
| `id` | `{region}_{type}_{…}`, e.g. `sahel_global`, `sahel_adminregion_mli`, `sahel_hydrobasin_niger_basin`, `europe_wdpa_0` |
| `name` | Localized. Only the countries have translations (from `data-processing/data/country-names-translations.csv`, a local file, not in git) |
| `region` | ID of a region in `regions.json` |
| `code` | ISO3 for countries, HydroBASINS ID for Sahel basins, a generated code for the rest. `region` + `type` + `code` must be unique (database unique index) |
| `geometry` | GeoJSON `Polygon` or `MultiPolygon`, EPSG:4326. The seed also fills the PostGIS column `geometry_4326` from it |
| `bbox` | `[minX, minY, maxX, maxY]` |
| `type` | One of `global`, `admin_region`, `hydro_basin`, `wdpa`, `eco_region`, `landscapes` ([`LOCATION_TYPE`](../../app/src/cms/collections/Location.ts)) |
| `parent` | ID of another location, or `null` (unused today). Must not form a loop |

**Notebooks:**

- [`05_locations_preparation.ipynb`](../notebooks/05_locations_preparation.ipynb) — Sahel: global boundary, countries (GADM + OSM), HydroBASINS, WDPA protected areas. Reads from `gs://wetlands-gap-map/original_data`. Also writes `data/processed/locations_simplified.geojson`, the source of the `locations_simplified` tiles in [`scripts/create_mbtiles.py`](../scripts/create_mbtiles.py), which reads it from `data/raw/vectors/`. The indicator-data notebooks read the locations from `locations.json` instead.
- [`05b_europe_locations_preparations.ipynb`](../notebooks/05b_europe_locations_preparations.ipynb) — Europe: region boundary, countries, river basins, protected areas, from the European Wetlands Atlas data in `data/raw/`. Geometries are simplified (tolerance `0.0075`) and rounded to 4 decimals to keep the file size down. The protected area IDs are the row index of the source file, so they stay stable between runs as long as the file doesn't change.

**Update logic:** both notebooks drop every record of *their* region from `locations.json` and append the newly generated ones, keeping the other regions untouched. They assert that the new IDs don't clash with other regions'. Running the notebook again is safe.

### `indicator-data.json`

The chart data of an indicator at a location: one record per indicator × location.

```json
{
  "id": "wetland-ramsar-europe_adminregion_alb",
  "indicator": "europe-wetland-types-ramsar",
  "location": "europe_adminregion_alb",
  "data": [
    { "id": "wetland_ramsar_europe_adminregion_alb_0", "type": "", "unit": "%", "color": "#3BCC9B", "group": "", "label": "coastal", "value": 36.12, "format": "number" },
    { "id": "wetland_ramsar_europe_adminregion_alb_1", "type": "", "unit": "%", "color": "#1E90FF", "group": "", "label": "inland",  "value": 57.5,  "format": "number" },
    { "id": "wetland_ramsar_europe_adminregion_alb_2", "type": "", "unit": "%", "color": "#FFA500", "group": "", "label": "manmade", "value": 6.38,  "format": "number" }
  ]
}
```

| Field | Notes |
| --- | --- |
| `id` | `{prefix}-{location id}` (e.g. `wetland-types-sahel_wdpa_1313`), or `{region}-{slug}` when it isn't tied to a location name (e.g. `sahel-costs-11`, `sahel-roi-mli`) |
| `indicator` | ID of an indicator in `indicators.json` |
| `location` | ID of a location in `locations.json`, **of the same region as the indicator** |
| `data` | Array of chart items. The seed only checks that it's an array of JSON values; its shape is a convention between the notebooks and the front end ([`IndicatorChartData`](../../app/src/containers/indicators/types.ts)) |

Chart item fields:

| Field | Meaning |
| --- | --- |
| `id` | Unique ID of the item within the record |
| `label` | Key of the item, translated through the indicator's `labels` |
| `value` | Number (or array of numbers) |
| `unit` | E.g. `%`, `tCO2e/ha`, `$/ha/yr` |
| `format` | `number` or `percentage` |
| `color` | Hex color of the item in the pie charts. Empty for costs and return on investment; the ranking bars of mitigation take their colour from `type` instead |
| `type` | `protection` / `restoration` (mitigation, costs, ROI), `""` otherwise |
| `group` | `wetlands` / `non-wetlands` (mitigation, costs, ROI), `""` otherwise |

Records per indicator and the notebook that generates them:

| Indicator | Records | Record ID prefix | Notebook |
| --- | --- | --- | --- |
| `sahel-wetlands-mitigation-potential` | 27 | `mitigation-` | [`06a_mitigation_data_preparation`](../notebooks/06a_mitigation_data_preparation.ipynb) |
| `sahel-cost-of-intervention` | 14 | `sahel-costs-` | [`06b_costs_data_preparation`](../notebooks/06b_costs_data_preparation.ipynb) |
| `sahel-return-on-investment` | 23 | `sahel-roi-` | [`06b_costs_data_preparation`](../notebooks/06b_costs_data_preparation.ipynb) |
| `sahel-wetland-types-get` | 2,068 | `wetland-types-` | [`07a_UPDATED_wetlands_inventory_data`](../notebooks/07a_UPDATED_wetlands_inventory_data.ipynb) (`07a_wetlands_inventory_data` and `07a_DEPRECATED_…` are older versions) |
| `sahel-wetland-types-ramsar` | 2,067 | `wetland-ramsar-` | [`07b_wetlands_ramsar_data`](../notebooks/07b_wetlands_ramsar_data.ipynb) |
| `sahel-ndp-composite` | 27 | `ndp-composite-` | [`08_ndp_data`](../notebooks/08_ndp_data.ipynb) |
| `sahel-ndp-water` | 27 | `ndp-water-` | [`08_ndp_data`](../notebooks/08_ndp_data.ipynb) |
| `europe-wetland-types-get` | 44,702 | `wetland-types-` | [`07c_europe_wetlands_atlas_data`](../notebooks/07c_europe_wetlands_atlas_data.ipynb) |
| `europe-wetland-types-ramsar` | 44,702 | `wetland-ramsar-` | [`07c_europe_wetlands_atlas_data`](../notebooks/07c_europe_wetlands_atlas_data.ipynb) |

**Update logic:** every indicator-data notebook merges its output the same way. It replaces the entries with the same ID in place, appends the new ones and drops the entries of *its own indicators* that are no longer generated, so it can be run again without touching the other indicators or regions. The Sahel notebooks (`06a`, `06b`, `07a_UPDATED`, `07b`, `08`) do it in a `save_indicator_data` function, and `07c` inline.

- The location IDs come from `locations.json` (the Sahel notebooks read their region's locations from it), so run `05`/`05b` first. The Sahel notebooks stop with an error if an entry points at a location that isn't in the file; `07c` drops those entries (the Europe locations outside the region).
- Indicator IDs are region-prefixed (`sahel-wetland-types-get`), and location IDs are `{region}_{type}_{code}` (`sahel_adminregion_mli`, `sahel_global`).
- Labels aren't written into the indicator data: they live in the `labels` of `indicators.json`.

`06b` gives the same cost data to the global location and every country of the region, numbered `sahel-costs-0` (global) then by country ID, so the IDs stay stable while the countries don't change. The committed file predates this: it has 14 cost entries, on the global location and 13 countries, and the next run of `06b` brings them to 27 (26 countries).

Known caveat of the Sahel notebooks (December 2026):

- `07b` reads the current Ramsar shapefiles on GCS, which give different values from the committed file for `sahel_global` and a few countries (43 chart items). Review that diff before committing a re-run.

### Hand-edited files and `data:export`

`regions.json`, `categories.json` and `indicators.json` are written by hand: no notebook is involved. Any change to them (texts, translations, order, default indicators, new categories or indicators…) is edited directly in the JSON, committed, and seeded.

For reference, the seeding files can also be regenerated from a database with:

```bash
cd app
pnpm data:export:<env>                      # dev | staging
pnpm data:export:dev --only=indicators       # only some files: regions, locations, categories, indicators, indicator-data
```

[`app/scripts/export.ts`](../../app/scripts/export.ts) overwrites the files in `app-initial-data/` with the content of the database, translations included. Since the CMS can no longer edit the seeded collections, the database should match the files after a seed; the export is mainly useful to bootstrap files or to check for drift. Review the diff before committing.

---

## 2. Tables managed in the CMS (not seeded)

These collections are edited by logged-in users in the CMS admin. The seed never writes them, but they **reference** seeded rows, which is why the seed checks them before deleting anything (see [Orphans](#orphans-rows-removed-from-the-files)).

The previous `layers.json` seeding file is gone: layers are only managed in the CMS.

### `layers` ([`Layers.ts`](../../app/src/cms/collections/Layers.ts))

Map layers.

| Column / field | Notes |
| --- | --- |
| `id` | Slug. Indicator and contextual layers are region-prefixed (`sahel-mitigation-potential`); landscape layers keep their own IDs |
| `name` | Localized (`layers_locales`) |
| `config` | JSON with `source` (Mapbox [source spec](https://docs.mapbox.com/style-spec/reference/sources/), `vector` or `raster`) and `styles` (Mapbox [layers spec](https://docs.mapbox.com/style-spec/reference/layers/)). Raster sources point at the tiler (COGs in GCS), vector sources at Mapbox tilesets (`mapbox://…`) |
| `params_config` | JSON array of `{ key, default }` parameters injected into `config` (e.g. `opacity`, `visibility`) |
| `legend_config` | Localized JSON: `{ type: "basic" \| "choropleth" \| "gradient", items: [{ color, value, label? }] }` |
| `type` | `indicator`, `contextual` or `landscape` |
| `indicators` | Only for `indicator` layers (at least one, all of the same region). Stored in `layers_rels` (`indicators_id`, **ON DELETE CASCADE**) |
| `region` | Only for `contextual` layers (`region_id`, ON DELETE SET NULL); cleared for the other types |

The COGs and MBTiles behind the layers are produced by [`scripts/create_cogs.py`](../scripts/create_cogs.py) and [`scripts/create_mbtiles.py`](../scripts/create_mbtiles.py), or with `tippecanoe` in some notebooks (`05b`, `06a`), and the layer itself is then created by hand in the CMS.

### `landscapes` ([`Landscapes.ts`](../../app/src/cms/collections/Landscapes.ts))

The landscape stories.

| Column / field | Notes |
| --- | --- |
| `id` | Slug |
| `name`, `description` | Localized rich text (`landscapes_locales`) |
| `cover` | Media (`cover_id`, ON DELETE SET NULL) |
| `category` | Seeded category (`category_id`, ON DELETE SET NULL). Its region is the landscape's region |
| `geo_location` | Point shown on the map |
| `location` | Optional seeded location of the category's region (`location_id`, ON DELETE SET NULL) |
| `published` | Hidden when unchecked |
| `steps` (`landscapes_steps`, `landscapes_steps_locales`) | Ordered steps of type `map` or `chart`, with a localized `sidebar` rich text. Map steps store a `map` JSON (`bbox`, `layers` as layer IDs — not a foreign key). Chart steps reference a seeded indicator (`chart_indicator_id`) and location (`chart_location_id`), both ON DELETE SET NULL |

### `faqs` ([`Faqs.ts`](../../app/src/cms/collections/Faqs.ts))

`id` (slug from the question), localized `question` and `answer` (rich text), `order`. No references to seeded data.

### `media` ([`Media.ts`](../../app/src/cms/collections/Media.ts))

Uploaded images (`alt`, `filename`, sizes…), stored in GCS in production. Used as covers of landscapes, regions and categories, and inside rich text. Regions and categories reference media **by filename** in the seeding files, so a cover must be uploaded in the CMS **before** the seed that uses it.

### `users` ([`Users.ts`](../../app/src/cms/collections/Users.ts))

CMS accounts (email + password, `users_sessions`). Never in the seeding files. Database dumps include the password hashes: keep them private.

---

## 3. Running a seed

### What the seed does

[`app/scripts/seed.ts`](../../app/scripts/seed.ts) makes the five seeded collections match the files exactly. It runs in **a single transaction**: if anything fails, nothing is written.

1. **Read and validate the shape** of the five files (zod schemas in [`seed/files.ts`](../../app/scripts/seed/files.ts)). Every schema error of every file is reported at once.
2. **Validate consistency** across files and with the database ([`seed/validate.ts`](../../app/scripts/seed/validate.ts)), see [Checks](#checks).
3. **Find orphans**: rows (or translations) in the database that the files don't have. Without `--delete-orphans` the run stops and lists them.
4. **Delete orphans** (only with `--delete-orphans`), children first, after checking that no editable content references them.
5. **Upsert** every record, in dependency order: regions → locations → categories → indicators → indicator data. Then the default indicators of the categories.
6. **Commit**, or roll back if `--dry-run`.

The seed writes through drizzle (SQL), not through the Payload API: collection hooks and access control don't run, which is how it can write collections that are read-only in the CMS. The front end reads these collections through the REST API without caching, so nothing needs to be revalidated afterwards.

### How to run it

From `app/`, with an env file holding the `DATABASE_URI` of the target database:

| Command | Env file |
| --- | --- |
| `pnpm data:seed:dev` | `app/.env` |
| `pnpm data:seed:staging` | `app/.env.staging` |
| `pnpm data:seed:production` | `app/.env.production` |

The staging and production URIs are the `DATABASE_URI` config var of the Heroku app. `app/.env` is your local file and may point at a shared database rather than a local one: check it before running `data:seed:dev`.

Options:

| Option | Effect |
| --- | --- |
| `--dry-run` | Does the whole run, prints what would be written, and rolls back |
| `--delete-orphans` | Deletes the rows and translations that are in the database but not in the files (see below) |
| `--only=regions,locations,…` | Only deletes/upserts the given collections (`regions`, `locations`, `categories`, `indicators`, `indicator-data`). All files are still read and validated. For development: collections reference each other, so a partial run can fail on a foreign key |
| `--files=<dir>` | Seeds from another directory instead of `../app-initial-data` |

**Always seed staging first.** Production is only seeded with the same files once the QA on staging has passed (see [After seeding](#after-seeding)).

Recommended sequence:

```bash
cd app
git lfs pull                                  # make sure the JSON files are real content

# 1. Staging
pnpm data:seed:staging --dry-run              # check the target, the validation and the counts
pnpm data:seed:staging                        # apply
# → QA on staging

# 2. Production, once the QA has passed, from the same commit
pnpm data:seed:production --dry-run
pnpm data:seed:production
# → smoke test on production
```

Before writing, the seed prints the target (`🌱 Seeding staging (host/db) from …`). **Check it**: the env files of your machine may point anywhere. Each step then prints how many rows it deleted or upserted (`✏️  locations upserted: 46772`; ✏️ marks any count above 0), and the run ends with `✅ Done: N rows written` (or `↩️ Dry run rolled back: N rows would be written`).

These counts are totals, not changes: an upsert writes every record of the files, changed or not, so an unchanged file still shows all its rows. In the dry run, check that no orphans are listed and that each `… upserted` count matches the records of its file. The actual changes are in the `git diff` of the seeding files.

On an empty database (to test migrations), apply the migrations first and seed with `PAYLOAD_MIGRATING=true`, so Payload doesn't push the schema itself:

```bash
pnpm payload migrate
PAYLOAD_MIGRATING=true pnpm data:seed:dev
```

### Before seeding

- **Back up** staging/production first. The URI is in the env file, not in your shell, so read it from there:

  ```bash
  cd app
  DATABASE_URI=$(grep '^DATABASE_URI=' .env.staging | cut -d= -f2- | tr -d '"')   # or .env.production
  pg_dump -Fc "${DATABASE_URI:?not found in the env file}" > staging-$(date +%F).dump
  ```

  `${DATABASE_URI:?…}` stops if the URI is empty: `pg_dump ""` would otherwise back up the default local database without any error.
- **Schema up to date**: the target database must have every migration of the branch applied (deployments run `payload migrate`; in development Payload pushes the schema on start). Seeding a new field before its migration fails.
- **Covers uploaded**: any new `cover` filename must exist in the target's `media` collection. Media are per-environment, so upload in staging *and* production.
- **Files up to date**: `git lfs pull`, and run the notebooks in order (`05`/`05b` before the indicator-data notebooks), since indicator data must point at existing locations.
- **Run the unit tests** of the seed after changing its code: `pnpm test scripts/seed`.

### Checks

All failures of a check are reported together, so one run lists everything to fix. Nothing is written if any check fails.

| Check | Fails when |
| --- | --- |
| Schema | A field is missing, has the wrong type, an unknown location `type`, an invalid color, a negative `order`, a geometry that isn't a `Polygon`/`MultiPolygon`… |
| Unique IDs | Two records of the same file share an `id` |
| References | A location/category points at an unknown region; a location at an unknown parent; an indicator at an unknown category; a default indicator is unknown or belongs to another category; an indicator-data record points at an unknown indicator or location |
| Location keys | Two locations share `region` + `type` + `code`, or the `parent` chain loops |
| Indicator-data region | The indicator's region (through its category) differs from the location's region |
| Global locations | A published region doesn't have exactly one `global` location, or an unpublished region has locations |
| ID prefixes | Location IDs don't start with `{region}_`; category/indicator IDs don't start with `{region}-`; indicator-data IDs neither end with `-{location}` nor start with `{region}-` |
| Category names | Two categories of the same region have the same name |
| Covers | A region/category `cover` isn't the filename of a media row in the target database |

### Update logic

- **Upsert by ID.** A record whose `id` exists is updated, a new one is inserted. `createdAt` is kept, `updatedAt` is set to the time of the seed (for every row, changed or not), and every other column takes the file's value.
- **The file is the whole truth.** Fields set to `null` in the file become `null` in the database (e.g. removing a `cover` clears it). Anything changed in the database by other means is overwritten on the next seed.
- **Translations** are upserted per record and locale (`_locales` tables, keyed by locale + parent ID). A locale block that omits an optional field writes `null` for it; required localized fields (`name`, the region intro texts) fall back to the English value. Always include the required fields in a translated block, or the export will later write the English value as if it were a translation.
- **Default indicators** (`categories_rels`, `path = 'defaultIndicators'`) have no natural key: they are deleted and reinserted as a whole, in the order of the file.
- **Locations** are inserted parents first, and their PostGIS `geometry_4326` column is recomputed from `geometry`.
- **Changing an ID** is a delete + insert: the old ID becomes an orphan. Orphans are deleted *before* the upserts, so a location can change its ID while keeping its `region` + `type` + `code`.
- Rows are written in batches of 100.

### Orphans: rows removed from the files

An orphan is a record whose ID isn't in the file, or a translation (record + locale) that the file no longer carries. By default **the seed fails and lists them**:

```text
❌ 3 rows in the database are missing from the seed files. Run again with --delete-orphans to delete them:
  - locations 'europe_wdpa_123'
  - indicators 'sahel-foo'
  - categories 'sahel-climate-mitigation-potential': translation 'fr'
```

Find out why they're missing before deleting them (a notebook dropped them on purpose, an ID was renamed, or the files are out of date). With `--delete-orphans`, the seed deletes them, children first, **unless editable content still references them**. It reads the foreign keys of the schema to find every CMS column pointing at a seeded table (`layers_rels.indicators_id`, `landscapes.category_id`, `landscapes.location_id`, `landscapes_steps.chart_indicator_id`, `landscapes_steps.chart_location_id`, `layers.region_id`…). Their ON DELETE rules would otherwise silently cascade or null editors' work, so the run stops instead:

```text
❌ Rows removed from the seed files are still referenced by editable content:
  - layers_rels.indicators_id references the removed indicators 'sahel-foo' (1 row)
```

Fix it in the CMS first (unlink or repoint the layer/landscape), then seed again. Note that `landscapes_steps.map` stores layer IDs inside JSON, not as a foreign key: the seed doesn't see those references, but they point at layers, which the seed never deletes.

Deleting a record cascades to its translations and to the `_rels` rows pointing at it (e.g. `layers_rels` for an indicator, which is why those references block the deletion). Other foreign keys between seeded tables are ON DELETE SET NULL, so remove the dependent records from the files too (e.g. the indicator data of a removed indicator): the checks reject a file that still references a removed record.

### After seeding

**Check the row counts.** Every seeded table must hold exactly as many rows as its file has records (the seed fails on orphans, so there can't be more). From `app/`, with `DATABASE_URI` read from the env file as for the [backup](#before-seeding):

```bash
node -e 'for (const f of ["regions", "locations", "categories", "indicators", "indicator-data"]) console.log(f, require(`../app-initial-data/${f}.json`).length)'

psql "${DATABASE_URI:?not found in the env file}" -c "
  SELECT 'regions' AS seeded_table, count(*) FROM regions
  UNION ALL SELECT 'locations', count(*) FROM locations
  UNION ALL SELECT 'categories', count(*) FROM categories
  UNION ALL SELECT 'indicators', count(*) FROM indicators
  UNION ALL SELECT 'indicator-data', count(*) FROM indicator_data"
```

A difference means the seed didn't run against this database or from these files: check the target it printed and the commit.

On staging, this is the QA that gates the production seed; on production, a quick check that the seed went as on staging. Smoke test the environment: the map for each region (`?region=sahel`, `?region=europe`), every category and its indicator charts, a few locations of each type (search included), in English and French; the landscapes list and one landscape with its map and chart steps; and check that the CMS still refuses to edit the seeded collections.

### Typical workflows

In every row, "seed" means the full sequence: staging (dry run, then for real), QA, then production. CMS steps (layers, landscapes, media) are per environment, so they are done in both staging and production.

| Change | Steps |
| --- | --- |
| Fix a text or translation of a region/category/indicator | Edit the JSON → commit → seed (dry run, then for real) |
| New indicator with a map layer | Add it to `indicators.json` (and to `defaultIndicators` if needed) → seed → create the layer in the CMS of each environment and link it to the indicator |
| Refresh the chart data of an indicator | Re-run its notebook → review the diff of `indicator-data.json` → commit → seed |
| New or changed locations | Re-run `05`/`05b`, then the indicator-data notebooks of that region → seed. If locations disappear, the seed lists them as orphans; check that no landscape uses them |
| New category/region cover | Upload the image in the CMS of each environment → put its `filename` in the JSON → commit → seed |
| Remove an indicator | Unlink its layers / landscape chart steps in the CMS → remove it and its indicator data from the files → seed with `--delete-orphans` |
