# Offline game titles

`titles.tsv.gz` contains game titles and console labels from [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access). The structured data is [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing). The snapshot was retrieved on 21 December 2026.

The generator selects video games (P31 Q7889) by console (P400) and collects English, French and multilingual labels. It combines identical names and keeps the supported console names alongside each title. Each UTF-8 line has a title, one tab and comma-separated platforms. The catalogue is independent of the test photos and annotations. Platform listings and translations can be incomplete.

To refresh the snapshot, run `python ocr/tools/build_catalog.py` from the repository root with Python 3.12 and internet access, then rebuild the OCR image. Only the refresh command contacts Wikidata. The service uses the compressed file shipped with its image.

## Visual references

The five `spines*.npz` files were generated on 21 December 2026 from the community-maintained [LaunchBox Games Database](https://feedback.launchbox-app.com/en/help/articles/7279041-metadata-and-media-basics). They contain **12,359 scans of 9,845 platform/title pairs** with 8,230 distinct title strings across the 31 console labels supported by the app. No photos, manually annotated titles or OCR outputs from the benchmark were used to build the catalogue.

- `spines.npz` keeps the 1,501 original PS3 (all regions) and Xbox 360 (North America and United States) references intact.
- `spines-eu-*.npz` adds 7,345 scans selected from the `Box - Spine` records in [Metadata.zip](https://gamesdb.launchbox-app.com/Metadata.zip) for the other 30 systems, including European editions of Xbox 360. The European count includes the generic Europe label and national records from France, Germany, Spain, Italy, the UK, Sweden, the Netherlands, Finland, Norway and Greece. The French column counts only records explicitly tagged France.
- `spines-global.npz` adds 3,513 scans. The selection considers worldwide releases and, for consoles with fewer than 200 European records, North American releases. The limit was 300 additional files per console in filename order. No PS3 scans were reimported.

We excluded corrupt files, CRC32 mismatches, unusable dimensions, duplicate scans for the same title on the same platform within a file and strips with fewer than six distinctive points. The resulting archives occupy 78.8 MB and contain 672,547 quantised RootSIFT descriptors, feature coordinates, coarse edge signatures and source metadata. They contain no scan files. Artwork belongs to its respective owners.

| Console | Usable scans | European | France | Distinct titles |
|---|---:|---:|---:|---:|
| 32X | 52 | 18 | 0 | 34 |
| Dreamcast | 358 | 96 | 0 | 299 |
| Game Boy | 114 | 46 | 1 | 108 |
| Game Boy Advance | 293 | 67 | 0 | 225 |
| Game Boy Color | 55 | 22 | 2 | 49 |
| Game Gear | 308 | 64 | 0 | 275 |
| GameCube | 408 | 136 | 5 | 288 |
| Master System | 280 | 270 | 0 | 261 |
| Mega Drive | 432 | 154 | 0 | 350 |
| Mega-CD | 215 | 66 | 0 | 145 |
| NES | 351 | 62 | 2 | 342 |
| Nintendo 3DS | 211 | 208 | 11 | 165 |
| Nintendo 64 | 211 | 40 | 0 | 170 |
| Nintendo DS | 1277 | 1251 | 57 | 1004 |
| PS Vita | 216 | 27 | 1 | 202 |
| PS1 | 1522 | 1505 | 193 | 1089 |
| PS2 | 1166 | 1125 | 16 | 998 |
| PS3 | 926 | 294 | 2 | 633 |
| PS4 | 225 | 218 | 2 | 205 |
| PS5 | 134 | 80 | 0 | 119 |
| PSP | 264 | 132 | 2 | 207 |
| SNES | 323 | 115 | 7 | 220 |
| Saturn | 183 | 183 | 0 | 180 |
| Switch | 376 | 195 | 8 | 313 |
| Switch 2 | 13 | 9 | 0 | 13 |
| Wii | 259 | 178 | 20 | 228 |
| Wii U | 215 | 15 | 0 | 179 |
| Xbox | 426 | 423 | 2 | 376 |
| Xbox 360 | 1494 | 622 | 2 | 1120 |
| Xbox One | 47 | 18 | 0 | 43 |
| Xbox Series X\|S | 5 | 0 | 0 | 5 |
| **Total** | **12,359** | **7,639** | **333** | **9,845** |

Coverage varies considerably. For example, Xbox Series X|S has just five global or US references. A regional scan can contain a localized logo even if the catalogue supplies an English title. The region identifies the reference and is never inferred as the region of the user's copy.

### Rebuild or extend

Use independent scans you have permission to use. Each image should show a single cropped spine, with its platform mark at the left or top. Use a headerless UTF-8 TSV with four columns in this order — collection platform label, full game title, relative image path and decimal CRC32 (the last field may be empty). A fifth column optionally records the region. All archives store the four fields in `names`. The additional archives store the fifth in `regions`. Use the same versions of OpenCV and NumPy as the service.

From `ocr/`, export the existing reference list, optionally edit it, and rebuild from a local directory containing those files. For the shipped snapshot, the third column identifies the source object at `https://images.launchbox-app.com/<filename>`. A source file may change or become unavailable. Verify checksums before rebuilding.

```sh
python -c 'import csv, numpy as np, sys; a=np.load("catalog/spines-eu-nintendo.npz", allow_pickle=False); csv.writer(sys.stdout, delimiter="\t").writerows(np.column_stack((a["names"], a["regions"])))' > references.tsv
python -m tools.build_visual references.tsv /path/to/independent-scans --output catalog/spines-eu-nintendo.npz
```

Use a new filename such as `catalog/spines-local.npz` to extend the collection without overwriting existing files. Rebuild the container after replacing or adding an index. Keep scans outside the Docker build context. No network access or image directory is required at inference time.
