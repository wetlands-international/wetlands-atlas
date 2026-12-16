# Adding climate mitigation potential data for Europe

## Index

- [Overview](#overview)

1. [Decide the scope](#1-decide-the-scope)
2. [Prepare the indicator data (notebook)](#2-prepare-the-indicator-data-notebook)
3. [Prepare the map layer and upload it to Mapbox](#3-prepare-the-map-layer-and-upload-it-to-mapbox)
4. [Add the category and indicators to the seeding files](#4-add-the-category-and-indicators-to-the-seeding-files)
5. [Seed](#5-seed)
6. [Create the layer in the CMS](#6-create-the-layer-in-the-cms)
7. [Code changes](#7-code-changes)
8. [QA](#8-qa)

- [Checklist](#checklist)

## Overview

Step-by-step guide to add a **Climate Mitigation Potential** topic to the Europe region, using the existing Sahel topic as the reference. It covers the data processing (notebooks), the seeding files edited by hand, the map layer in Mapbox and the CMS, and the code. For the seeding files and the seed itself, see [`seeding-data-guide.md`](seeding-data-guide.md).

**What exists for the Sahel.** The category `sahel-climate-mitigation-potential` holds six indicators:

| Indicator | Chart (indicator data) | Map layer (CMS) | Data produced by |
| --- | --- | --- | --- |
| `sahel-wetlands-mitigation-potential` | Ranking bars, wetlands / non-wetlands sections | `sahel-mitigation-potential` (vector, by country) | [`06a_mitigation_data_preparation`](../notebooks/06a_mitigation_data_preparation.ipynb) |
| `sahel-cost-of-intervention` | Ranking list | — | [`06b_costs_data_preparation`](../notebooks/06b_costs_data_preparation.ipynb) |
| `sahel-return-on-investment` | Ranking bars | — | [`06b_costs_data_preparation`](../notebooks/06b_costs_data_preparation.ipynb) |
| `sahel-wetlands-ecosystems-typology` | — | Raster layer | — |
| `sahel-peatlands` | — | Raster layer | — |
| `sahel-irrecoverable-carbon` | — | Raster layer | — |

The chart data covers the global location (`sahel_global`) and the countries (`admin_region`), not the river basins or protected areas.

**What exists for Europe.** Nothing. A `europe-climate-mitigation-potential` category with `europe-wetlands-mitigation-potential` and `europe-wetlands-ecosystems-typology` indicators existed in the seeding files without data, and was removed in commit `d52fc4d` (WM-121). Its JSON can be recovered from the parent commit as a starting point:

```bash
git show d52fc4d^:app-initial-data/categories.json | git lfs smudge > /tmp/categories-before.json
git show d52fc4d^:app-initial-data/indicators.json | git lfs smudge > /tmp/indicators-before.json
```

**How the pieces fit.** The front end needs five things for a widget to work, and each lives in a different place:

| Piece | Where | Who writes it |
| --- | --- | --- |
| Category and indicators (texts, labels, order) | `app-initial-data/categories.json`, `indicators.json` | By hand |
| Chart data per location | `app-initial-data/indicator-data.json` | A notebook |
| Map tiles | Mapbox tileset | A notebook / script, then uploaded |
| Map layer (style, legend, link to the indicator) | CMS `layers` collection | By hand in the CMS, per environment |
| Chart rendering | `app/src/components/chart/index.tsx` | Code, only for a new chart type |

---

## 1. Decide the scope

Before processing anything, agree on:

- **Indicators.** Which of the six Sahel indicators Europe gets (at least `europe-wetlands-mitigation-potential`), and whether any is new. Reusing the Sahel chart types needs no code change (see [Code changes](#7-code-changes)).
- **Source data.** The Sahel data comes from `Mitigation_Country_clean.csv` in `gs://wetlands-gap-map/original_data` (global, by country). It has rows for all 39 European countries of `locations.json`, but the wetland interventions are sparse there (December 2026):

  | Column | European countries with a value |
  | --- | --- |
  | Reforestation AVG, Forest management AVG | 36 |
  | Peatland restoration | 17 |
  | Reduce peatland degradation | 3 |
  | Reduce deforestation AVG, Grassland and savanna fire mgmt, Reduce Mangrove conversion, Mangrove restoration | 0 |

  The "Wetlands" section of the chart would therefore be empty for many countries. Decide with the client whether this source is enough or whether new European data replaces it, and which interventions (labels) it has.
- **Locations.** Countries and the `europe_global` location, as for the Sahel, or also river basins and protected areas. The data must use the location IDs of `locations.json` (`europe_adminregion_alb`, `europe_global`, …).
- **Map layer.** Which value the map shows (the Sahel layer shows the average wetlands mitigation potential per country) and its classes.

---

## 2. Prepare the indicator data (notebook)

Create a new notebook, e.g. `data-processing/notebooks/06c_europe_mitigation_data_preparation.ipynb`, from [`06a_mitigation_data_preparation`](../notebooks/06a_mitigation_data_preparation.ipynb) (and [`06b_costs_data_preparation`](../notebooks/06b_costs_data_preparation.ipynb) for costs and return on investment). Copy rather than parametrize `06a`, so the Sahel notebook stays untouched. [`07c_europe_wetlands_atlas_data`](../notebooks/07c_europe_wetlands_atlas_data.ipynb) is the reference for reading Europe data.

Changes from `06a`:

1. **Region constants** in the configuration cell:

   ```python
   REGION = 'europe'
   GLOBAL_LOCATION_ID = f'{REGION}_global'
   LOCATIONS_JSON = '../../app-initial-data/locations.json'
   INDICATOR_DATA_JSON = '../../app-initial-data/indicator-data.json'
   ```

2. **Locations from `locations.json`**, which already filters by `REGION` (same cell as in `06a`). The countries' `code` is the ISO3 code, which joins with the `ISO` column of the CSV.
3. **Source data**: load it, keep the European countries (`df[df['iso'].isin(countries['code'])]`), and add the `global` row (the Sahel uses the mean of the countries; decide whether an area-weighted value or a published European total is more appropriate).
4. **Interventions**: update `intervention_type_map` (`protection` / `restoration`), `ecosystem_type_map` (`wetlands` / `non-wetlands`) and `color_map` to the interventions of the source. `type` sets the colour of the bar and `group` the section of the chart (see [Code changes](#7-code-changes)).
5. **Entries**: the cell that builds them already uses `REGION`, so it writes:

   ```json
   {
     "id": "mitigation-europe_adminregion_alb",
     "indicator": "europe-wetlands-mitigation-potential",
     "location": "europe_adminregion_alb",
     "data": [
       { "id": "mitigation-europe_adminregion_alb-0", "type": "restoration", "unit": "tCO2e/ha", "color": "#98ed93", "group": "non-wetlands", "label": "reforestation", "value": 54.0851, "format": "number" }
     ]
   }
   ```

   - Drop the rows without a value (`df_long['value'].notna()`): a missing intervention must be absent, not `null`.
   - Every `label` needs a display text in the indicator's `labels` ([step 4](#4-add-the-category-and-indicators-to-the-seeding-files)); the notebook doesn't write labels.

6. **Save** with `save_indicator_data(indicator_data_list, locations['id'])`, as `06a` does. It replaces only the entries of `europe-wetlands-mitigation-potential` and keeps every other indicator, and it fails if an entry points at a location missing from `locations.json`.

For **costs** and **return on investment**, follow `06b` the same way: the costs are the same for every location (`europe-costs-0` for `europe_global`, then the countries by ID), and the return on investment divides the mitigation potential by the cost, for the interventions both sources have.

Before committing `indicator-data.json`:

- Review the counts printed by `save_indicator_data` (updated / added / removed), and that no other indicator changed.
- The file is exported from the database with the keys of each chart item in Postgres JSONB order (`id`, `type`, `unit`, `color`, `group`, `label`, `value`, `format`). Write the new items in that order, so that the next export doesn't rewrite them. `06a` builds its items in another order (`id`, `type`, `group`, `label`, `color`, `value`, `format`, `unit`), so reorder the dict in the copy:

  ```python
  {
      "id": f"mitigation-{location}-{j}",
      "type": row['type'],
      "unit": "tCO2e/ha",
      "color": row['color'],
      "group": row['group'],
      "label": row['intervention'],
      "value": row['value'],
      "format": "number",
  }
  ```

  The same applies to the costs and return-on-investment items copied from `06b`, built as `id`, `type`, `label`, `value`, `unit`, `format`, `group`, `color`.
- Write whole amounts as integers (`46`, not `46.0`): pandas reads a column with empty cells as float.

---

## 3. Prepare the map layer and upload it to Mapbox

The Sahel layer `sahel-mitigation-potential` is a vector layer of the countries, coloured by the average wetlands mitigation potential (`wetlands_mitigation_AVG`). It is produced at the end of `06a` ("Vector layer" section).

1. **Build the GeoJSON** in the notebook: join the per-country values with the Europe country boundaries, `data/raw/vectors/europe_country_boundaries.geojson` (the file [`05b`](../notebooks/05b_europe_locations_preparations.ipynb) uses for the locations; a local file, not in git, with the location `id`, `name` and ISO3 `code` of the 39 countries), and compute the attribute the map shows, e.g.:

   ```python
   mitigation_df['wetlands_mitigation_AVG'] = mitigation_df[WETLANDS_INTERVENTIONS].mean(axis=1)
   countries = gpd.read_file('../data/raw/vectors/europe_country_boundaries.geojson')  # id, name, code (ISO3)
   mitigation_gdf = countries.merge(mitigation_df, left_on='code', right_on='iso', how='left')
   mitigation_gdf.to_file('../data/processed/mitigation_europe.geojson', driver='GeoJSON')
   ```

   Keep the countries without data (`how='left'`), so the map can show them as "No data". Keep only the attributes the style and legend use, to keep the tiles small.

2. **Create the MBTiles** with `tippecanoe`, as `05b` does for the Europe layers. `-l` sets the **source layer** name, which the layer style refers to:

   ```bash
   tippecanoe -o ../data/processed/mbtiles/mitigation_europe.mbtiles -zg --extend-zooms-if-still-dropping --force \
     -l mitigation_europe ../data/processed/mitigation_europe.geojson
   ```

   Alternatively, add the dataset to `DATASETS` in [`scripts/create_mbtiles.py`](../scripts/create_mbtiles.py), which converts with `ogr2ogr` and uploads in one go (the source layer is then the name of the input file). It runs from `data-processing/` and reads its inputs from `data/raw/vectors/`, so copy the GeoJSON there first. It also converts and uploads every dataset of `DATASETS` whose file exists, the Sahel tilesets included: comment out the others for the run.

3. **Upload to Mapbox**, either:
   - in Mapbox Studio (Tilesets → New tileset → upload the `.mbtiles`), or
   - with `upload_to_mapbox` ([`processing/data/storage/mapbox.py`](../src/processing/data/storage/mapbox.py)), which `create_mbtiles.py` calls. It needs `MAPBOX_USER` and `MAPBOX_TOKEN` (a token with the `uploads:write` scope) in `data-processing/.env`, and creates the tileset `<MAPBOX_USER>.<file name>`.

   Re-uploading under the same tileset ID replaces the tiles without changing the layer in the CMS.

4. **Note the tileset ID** (`<mapbox user>.mitigation_europe`) and the source layer name (`mitigation_europe`) for [step 6](#6-create-the-layer-in-the-cms). Check the tiles in Mapbox Studio: every country, the attribute values, and the zoom levels the map uses.

The raster layers of the other Sahel indicators (ecosystem typology, peatlands, irrecoverable carbon) are COGs served by the project's tiler instead: see [`scripts/create_cogs.py`](../scripts/create_cogs.py).

---

## 4. Add the category and indicators to the seeding files

Edit `app-initial-data/categories.json` and `indicators.json` by hand. The rules (IDs, translations, covers, validation) are in [`seeding-data-guide.md`](seeding-data-guide.md#1-seeding-files-app-initial-data).

**Category** (`categories.json`):

```json
{
  "id": "europe-climate-mitigation-potential",
  "name": "Climate Mitigation Potential",
  "description": "Explore the potential of wetlands and related ecosystems for climate change mitigation…",
  "region": "europe",
  "cover": "climate_mitigation.avif",
  "order": 1,
  "published": true,
  "defaultIndicators": ["europe-wetlands-mitigation-potential"],
  "locale": {
    "fr": { "name": "Potentiel d'atténuation climatique", "description": "…" }
  }
}
```

- `id` must start with `europe-`, and the name must be unique among the Europe categories.
- `order` sets its position among the Europe categories: shift the `order` of the others if it goes first.
- `cover` is the filename of an image already uploaded to the CMS media of every environment (the Sahel image can be reused).
- `defaultIndicators` are activated when the category opens. They must belong to the category; leave out the indicators without a layer, since activating them shows nothing on the map.
- Set `published: false` to seed it without showing it, and publish it once the data and layer are checked.

**Indicators** (`indicators.json`), one per indicator, e.g.:

```json
{
  "id": "europe-wetlands-mitigation-potential",
  "name": "Wetlands Mitigation Potential",
  "unit": null,
  "description": { "root": { … } },
  "category": "europe-climate-mitigation-potential",
  "widget": { "root": { … } },
  "labels": {
    "reforestation": "Reforestation",
    "peatland_restoration": "Peatland restoration"
  },
  "order": 1,
  "locale": {
    "fr": { "name": "Potentiel d'atténuation des zones humides", "description": { … }, "widget": { … }, "labels": { … } }
  }
}
```

- **The ID must end with the base ID of the chart type** (`-wetlands-mitigation-potential`, `-cost-of-intervention`, `-return-on-investment`), which selects the chart (see [Code changes](#7-code-changes)).
- `description` (info button) and `widget` (text above the chart) are Lexical JSON. Copy the structure from the Sahel indicator and change the texts, in particular the data source.
- `labels` maps every `label` of the indicator data to its display text, in each locale. A missing label shows the raw key.
- Translate `name`, `description`, `widget` and `labels` in the `fr` block.

---

## 5. Seed

Follow [Running a seed](seeding-data-guide.md#3-running-a-seed): commit the seeding files, then `pnpm data:seed:staging --dry-run`, `pnpm data:seed:staging`, QA, and production from the same commit.

Expected in the dry run: no orphans, and `categories upserted`, `indicators upserted`, `indicator data upserted` and `default indicators replaced` each higher than in the previous seed by the records added. The counts are totals of the files, not changes (see [Running a seed](seeding-data-guide.md#how-to-run-it)). A validation error usually means a location ID that isn't in `locations.json`, or an ID without the `europe-` prefix. The seed doesn't check the label keys: a missing label only shows in [QA](#8-qa).

The layer can only be linked to the indicator once the indicator is in the database, so the seed comes before [step 6](#6-create-the-layer-in-the-cms).

---

## 6. Create the layer in the CMS

In the CMS admin of **each environment** (staging, then production), create a layer (`Layers` → Create new). The previous Sahel layer is the model; open `sahel-mitigation-potential` and copy its fields.

| Field | Value |
| --- | --- |
| ID | `europe-mitigation-potential` (region-prefixed, like every indicator layer) |
| Name | e.g. "Wetlands' mitigation potential (average)", in English and French |
| Type | `Indicator` |
| Indicators | `europe-wetlands-mitigation-potential` (only indicators of the same region are offered) |
| Rendering (`config`) | Source and styles, below |
| Dynamic parameters (`params_config`) | `[{ "key": "opacity", "default": 0.8 }, { "key": "visibility", "default": true }]` |
| Legend (`legend_config`) | Classes, below, in each locale |

**Rendering**, adapted from the Sahel layer (one fill style for "No data", then one per class):

```json
{
  "source": { "type": "vector", "url": "mapbox://<mapbox user>.mitigation_europe" },
  "styles": [
    {
      "type": "fill",
      "source-layer": "mitigation_europe",
      "filter": ["!has", "wetlands_mitigation_AVG"],
      "paint": { "fill-color": "#b1b3b1", "fill-opacity": "@@#params.opacity" }
    },
    {
      "type": "fill",
      "source-layer": "mitigation_europe",
      "filter": ["all", ["<", "wetlands_mitigation_AVG", 1000]],
      "paint": { "fill-color": "#f7fcf5", "fill-opacity": "@@#params.opacity" }
    },
    {
      "type": "fill",
      "source-layer": "mitigation_europe",
      "filter": ["all", [">=", "wetlands_mitigation_AVG", 1000], ["<", "wetlands_mitigation_AVG", 2000]],
      "paint": { "fill-color": "#3da75a", "fill-opacity": "@@#params.opacity" }
    },
    {
      "type": "fill",
      "source-layer": "mitigation_europe",
      "filter": ["all", [">=", "wetlands_mitigation_AVG", 2000]],
      "paint": { "fill-color": "#00441b", "fill-opacity": "@@#params.opacity" }
    }
  ]
}
```

- `source-layer` must match the `-l` name of the tiles, and the attribute in the filters a property of the GeoJSON.
- `@@#params.<key>` injects a dynamic parameter: keep the opacity on every style, so the opacity slider works.
- The "No data" style only draws the countries without the attribute (tippecanoe leaves out null values), so it doesn't show through the class colours.
- Set the class breaks from the European values, and use `>=` on the lower bounds so no value falls between two classes. In the current source, the wetland averages range from 317 to 1,782 tCO2e/ha (17 countries), so the example's `>2000` class would be empty.

**Legend**, one item per class, in the order of the styles:

```json
{
  "type": "basic",
  "items": [
    { "color": "#f7fcf5", "label": "<1000", "value": 1 },
    { "color": "#3da75a", "label": "1000-2000", "value": 2 },
    { "color": "#00441b", "label": ">2000", "value": 3 },
    { "color": "#b1b3b1", "label": "No data", "value": 4 }
  ]
}
```

The legend is localized: switch the CMS to French and translate the labels.

Once saved, the indicator's toggle shows the layer on the map. Landscapes can then use it in their map steps.

---

## 7. Code changes

**None, if the indicators reuse the Sahel chart types.** The chart is chosen in [`app/src/components/chart/index.tsx`](../../app/src/components/chart/index.tsx) by the indicator ID without its region prefix (`toBaseId`), and nothing else in the app refers to a region. `europe-wetlands-mitigation-potential` therefore gets the same chart as `sahel-wetlands-mitigation-potential`, in the map panel and in landscape chart steps:

| Base ID | Chart | Uses |
| --- | --- | --- |
| `wetlands-mitigation-potential` | Ranking bars in two sections, "Wetlands" and "Non-wetlands", with a restoration / protection legend | `group` sets the section, `type` the bar colour (`restoration` dark green, `protection` light green), scaled to the highest value |
| `cost-of-intervention` | Ranking list | `label`, `value`, `unit` |
| `return-on-investment` | Ranking bars | Same as mitigation, without section titles |

A section without items is hidden, so a country with only non-wetland interventions shows only that section.

**Changes needed when the data doesn't fit these charts**, e.g. other groups than `wetlands` / `non-wetlands`, other types than `restoration` / `protection`, or a different chart:

1. Add the base ID to `CHART_INDICATORS` and a `case` to the switch in [`components/chart/index.tsx`](../../app/src/components/chart/index.tsx), using the chart components of `components/chart/` (ranking, bar, stacked bar, pie). Indicators without a `case` render no chart and log a warning.
2. Add the texts of new section titles or legend items to `insights.widgets` in [`app/src/i18n/messages/en.json`](../../app/src/i18n/messages/en.json) and `fr.json`.
3. Run `pnpm check-types`, `pnpm lint` and `pnpm test` in `app/`.

No database migration is needed: the category, indicators and layer are rows of existing collections.

---

## 8. QA

On staging, then on production:

- Map with `?region=europe`: the new category is listed in its position, with its cover, in English and French.
- Opening the category activates the default indicators and shows the layer, with its legend and opacity control.
- `europe_global` and several countries, including one with partial data and one without: the chart, labels and units; "No data" on the map for countries without values. Every bar must show a display text, in English and French: a raw key such as `peatland_restoration` is a `label` missing from the indicator's `labels`.
- The info button and the widget text.
- River basins and protected areas: no chart, or the chart, depending on the scope decided in [step 1](#1-decide-the-scope).
- The Sahel category still works as before.

---

## Checklist

| # | Step | Where | Per environment |
| --- | --- | --- | --- |
| 1 | Agree on indicators, source data, locations and map classes | — | — |
| 2 | Notebook writes the indicator data to `indicator-data.json` | `data-processing/notebooks/` | — |
| 3 | GeoJSON → MBTiles → Mapbox tileset | Notebook, Mapbox | No (one tileset) |
| 4 | Category and indicators by hand | `app-initial-data/categories.json`, `indicators.json` | — |
| 4 | Cover uploaded to the media | CMS | Yes |
| 5 | Seed: dry run, seed, QA | `app/`: `pnpm data:seed:<env>` | Yes |
| 6 | Layer created and linked to the indicator | CMS | Yes |
| 7 | Chart code, only for a new chart type | `app/src/components/chart/` | — |
| 8 | QA | Staging, then production | Yes |
