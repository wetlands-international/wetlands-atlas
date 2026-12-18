Wetlands - Data Processing
==============================

Data processing notebooks and scripts for the Wetlands project.

Guides:

- [Seeding data and database content](docs/seeding-data-guide.md): the seeding files of `app-initial-data/`, the notebooks that produce them, the tables managed in the CMS, and how to run a seed.
- [Adding climate mitigation potential data for Europe](docs/europe-climate-mitigation-guide.md): step by step, from the notebook to the map layer in the CMS.

--------

## Setup

### The environment

To run the notebooks you need to create an environment with the dependencies. There are two options:

#### Docker

If you have [docker](https://docs.docker.com/engine/install/) in your system,
you run a jupyter lab server with:

``` bash
docker compose up --build
```

And if you want to get into the container, use a terminal in jupyter lab,
vscode remote development or run this command:

```shell
docker exec -it data_processing_notebooks /bin/bash
```

#### UV environment

**If the enviroment is not already created**

Create the environment with:

``` bash
uv venv
```


Initialize the project (if not already initialized), this will create the `project.toml` file (if it does not exist):

``` bash
uv init
```

To activate the environment:
``` bash
source .venv/bin/activate
```

To install packages and automatically track dependencies in the `pyproject.toml`file, use:
```bash
uv add <package-name>
```

To make the `processing` package available in the environment, you can install it in editable mode:
```bash
pip install -e .
```

**If the environment is already created**

To replicate the project environment on another machine:
``` bash
uv venv
uv sync
```
This installs all dependencies listed in `pyproject.toml`.

To activate the environment:
``` bash
source .venv/bin/activate
```

To add new packages to the environment, you can use:
```bash
uv add <package-name>
```

To make the `processing` package available in the environment, you can install it in editable mode:
```bash
pip install -e .
```

### `git` (if needed) and pre-commit hooks

If this project is a new and standalone (not a module in a bigger project), you need to initialize git:

``` bash
git init
```

If the project is already in a git repository, you can skip this step.

To install the **pre-commit hooks**, with the environment activated and in the project root directory, run:

``` bash
pre-commit install
```

## Update the environment

If you need to add a new package to your project, you can install it using `uv pip`:
```bash
uv pip install <package_name>
```
Then, to update the `requirements.txt` file, run:

```bash
uv pip freeze > requirements.txt
```

## Data Processing Guide

#### Prerequisites

Before running the data processing scripts, ensure you have:

1. **Environment Setup**: Follow the setup instructions above to create and activate your environment
2. **Install the Processing Package**: Make sure the processing package is available by running:
   ```bash
   pip install -e .
   ```
3. **Sahel Boundary File**: Ensure you have the [Sahel region boundary file](https://drive.google.com/file/d/10I6Z6k_5laK70n1BpnWC_BWAHR8IbF2g/view?usp=drive_link) at:
   ```
   data/raw/Sahel-zone - extended - dissolved.gpkg
   ```
4. **Cloud Storage Credentials** (optional): If you want to upload results to cloud storage, configure your credentials in a `.env` file:

   **For AWS S3:**
   ```
   AWS_ACCESS_KEY_ID=your_access_key
   AWS_SECRET_ACCESS_KEY=your_secret_key
   AWS_SESSION_TOKEN=your_session_token  # if using temporary credentials
   AWS_DEFAULT_REGION=your_region
   AWS_BUCKET_NAME=your_bucket_name
   ```

   **For Google Cloud Storage:**
   ```
   GCS_BUCKET_NAME = your_bucket_name
   GCS_PROJECT_ID = your_project_id
   GCS_PRIVATE_KEY = your_private_key
   ```

### 1. Downloading Data

This project includes an automated script to download and process data for the Wetlands project. The script handles four main data sources:

1. **Sahel Boundary**: Region boundary data from Google Drive
2. **HydroBASINS Africa**: Watershed boundary data from HydroSHEDS
3. **Country Boundaries**: Administrative boundaries for Sahel region countries from OpenStreetMap
4. **Wetlands Data**: Additional wetlands-specific datasets

#### Running the Complete Data Processing Workflow

To download and process all data, simply run:

```bash
python scripts/download_data.py
```

#### Output Files

The script generates the following processed files:

- `data/processed/sahel_boundary.geojson` - Regional boundary for the Sahel area
- `data/processed/hydrobasins_sahel.geojson` - Watershed boundaries for the Sahel region
- `data/processed/countries_sahel.geojson` - Country boundaries for Sahel region countries
- `data/processed/IUCN_Classified_Sahel_2019-2023.tif` - Wetlands-specific datasets


### 2. Create MBTiles

To create MBTiles from the processed GeoJSON data, run the following command:

```bash
python scripts/create_mbtiles.py
```

This script will:

1. **Convert GeoJSON to MBTiles** for both hydrobasins and countries data
2. **Optimize MBTiles** for size and performance
3. **Save MBTiles** in the `data/mbtiles/` directory

#### Output Files

The script generates the following MBTiles files:

- `data/mbtiles/hydrobasins_sahel.mbtiles` - MBTiles for watershed boundaries
- `data/mbtiles/countries_sahel.mbtiles` - MBTiles for country boundaries

### 3. Create COGs

To create Cloud Optimized GeoTIFFs (COGs) from the processed raster data, run the following command:

```bash
python scripts/create_cogs.py
```

To process only some datasets, pass their names (keys of `DATASETS` in the script) as arguments:

```bash
python scripts/create_cogs.py "Europe Wetlands (3 classes)" "Europe Floodplains (classes 1-2)"
```

Source rasters are read from `data/raw/rasters/` and must already be in EPSG:3857. Reproject them first if needed, e.g.:

```bash
gdalwarp -t_srs EPSG:3857 -r near -srcnodata 0 -dstnodata 0 -multi -wo NUM_THREADS=ALL_CPUS \
  -co TILED=YES -co COMPRESS=DEFLATE -co BIGTIFF=IF_SAFER input.tif data/raw/rasters/input_3857.tif
```

This script will:

1. **Convert TIFF to COG format** for optimized cloud access and performance
2. **Apply appropriate resampling methods** (nearest neighbor for classified data)
3. **Save COGs** in the `data/processed/cogs/` directory
4. **Optionally upload to cloud storage** (Google Cloud Storage when configured)

#### Output Files

The script generates the following COG files:

- `data/processed/cogs/IUCN_Classified_Sahel_2019-2023.tif` - Cloud optimized wetlands classification raster
- `data/processed/cogs/europe_wetlands_by_type_cog.tif` - Europe wetland inventory (EXT & EWM)
- `data/processed/cogs/europe_wetlands_3classes_cog.tif` - Europe wetland inventory, 3 classes (nodata 0)
- `data/processed/cogs/europe_floodplains_classes1_2_cog.tif` - Europe floodplains, classes 1–2 (nodata 255)
