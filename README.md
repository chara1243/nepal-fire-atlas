# Nepal Fire Atlas

Interactive website showing MODIS active fire detections in Nepal (2012–2025), with monthly climate and vegetation series (2004–2024).

**Live site:** https://chara1243.github.io/nepal-fire-atlas/

## Features
- Seasonal and annual fire charts
- Map of fire locations with a fire-days filter
- Protected area comparison (total and density)
- Rainfall, temperature, NDVI, evapotranspiration and groundwater series
- Three colour themes and an image gallery

## Main results
- April holds about 54% of average annual fire pixel-days; March to May about 86%.
- 2016 and 2021 are the highest years.
- About 22% of pixel-days fall inside protected areas.

These come from the summary tables (`annual.csv`, `monthly.csv`).

## Data
| File | Content |
|---|---|
| `data/annual.csv` | Pixel-days per year, inside and outside protected areas |
| `data/monthly.csv` | Mean pixel-days per month |
| `data/protected_areas.csv` | Pixel-days by protected area |
| `data/locations.csv` | 1 km fire locations (Terra + Aqua) |
| `data/environment.csv` | Monthly environmental series |

Fire source: MODIS MOD14A1/MYD14A1 v6.1, https://doi.org/10.5067/MODIS/MOD14A1.061

## Limitations
- The map and the summary charts appear to use different sensor settings, so do not compare their totals.
- Detections are not restricted to forest. A pixel-day is not a fire event or burned area.
- Sources and units of the environmental series still need to be documented.




## Author
Charan Bhattarai
