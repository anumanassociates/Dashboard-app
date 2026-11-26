# Dashboard Logic Specification (`Drawing_Dashboard.pbix` & Google Sheet)

## 1. Source Artifacts & Connectivity
- **Power BI File:** `Drawing_Dashboard.pbix` (PBIR report definition with 2 pages: `Main Page` [18 visuals] and `Table` [14 visuals]).
- **Embedded PBIX Google Sheet Source:** `https://docs.google.com/spreadsheets/d/1HoLaA0DOdBU27fLJEYifGmDdyBWeZZLTYpeFNU6vtWE/edit?usp=sharing` (linked via action buttons in the PBIX report).
- **User Backing Google Sheet:** `https://docs.google.com/spreadsheets/d/1hrYklboLEDvEIBVaSB97wFu0w0MnI2_ulaVq2rV-5qQ/edit?gid=1533256463#gid=1533256463`
- **Google Sheet Tabs (9 tabs):**
  1. `Architecture`
  2. `Structure`
  3. `Mechanical`
  4. `Electrical`
  5. `Plumbing`
  6. `FireFighting`
  7. `MEPF`
  8. `Landscape`
  9. `Inventory`

---

## 2. Google Sheet Structure & Formulas
- **Discipline Tabs (`A..AG` columns):**
  - Core metadata columns covering Location, Category, Sheet No, Drawing Title, Level, Drawing Type, Submission Date / Expected Date, Drawing Link, and revision columns `R0` through `R7` (dates & remarks).
  - **Column `AD` (Current Revision No):** Formula resolves the latest populated revision code across `R0..R7` (note: `R7` check uses `>` instead of `<>`).
  - **Column `AE` (Current Revision Reason):** Formula resolves the remark/reason corresponding to the latest revision.
  - **Column `AF` (Status):**
    ```excel
    =IF((AD<>"")*(AE<>""),"Commented",IF(AD<>"","Received",""))
    ```
    - When `AD` (revision no) and `AE` (revision reason) are both non-empty -> `"Commented"`
    - When only `AD` is non-empty -> `"Received"`
    - Otherwise -> `""` (blank / Pending)
- **`Inventory` Tab:**
  - Lookup / dimension reference tables for `Location`, `Overall`, `Levels`, `Revision No`, `Drawing Status` (contains `"Recieved"` typo in `Inventory!I2`), and `Drawing Type`.

---

## 3. Power Query (M) Data Model & Queries
The Tabular Object Model (TOM) defines the following tables and M queries:
1. **`DRAWING DATA`** (Fact table combining the 8 discipline tabs):
   - Computes `DELAY` per row:
     ```powerquery
     if [LATEST SUBMISSION DATE] <> null
       then [LATEST SUBMISSION DATE] - [SUBMISSION DATES]
       else Date.From(DateTime.LocalNow()) - [SUBMISSION DATES]
     ```
   - Computes `LOOKUP FILTER` schedule-horizon / variance bucket:
     - Possible values: `On Time`, `14 days Ahead`, `+14 Days`, `+7 Days`, `-7 Days`, `-14 Days`, `Beyond 14 days`.
2. **`DISCIPLINE`** (Dimension)
3. **`LookUp Filter`** (Dimension)
4. **`CATEGORY`** (Dimension)
5. **`LOCATION`** (Dimension)
6. **`LEVEL`** (Dimension)
7. **`DRAWING STATUS`** (Dimension)
8. **`DRAWING TYPE`** (Dimension)
9. **`CALENDAR`** (Date dimension generated via `Query1(#date(2024,4,1), #date(2026,3,31))`)
10. **`Query1`** (Date list generator function)
11. **`Inventory`** (Reference/lookup source table)

### Relationships
- **8 active `* : 1` single-direction relationships** linking `DRAWING DATA` foreign keys to the respective dimension tables (`DISCIPLINE`, `LookUp Filter`, `CATEGORY`, `LOCATION`, `LEVEL`, `DRAWING STATUS`, `DRAWING TYPE`, `CALENDAR`).

---

## 4. DAX Measures & KPI Logic
1. **`DRAWING DATA[DrawingCount]`:**
   ```dax
   COALESCE(COUNT('DRAWING DATA'[DRAWING TITLE]), 0)
   ```
   - Used across KPI cards, stacked bar charts, donut charts, and breakdown matrices to count drawings while safely returning `0` instead of `BLANK()`.
2. **`CALENDAR[Today's  Date]`:**
   ```dax
   TODAY()
   ```
   - Reference date measure used for reporting date display.
3. **Key Visuals & Analytical Dimensions:**
   - **Page 1 (`Main Page` - 18 visuals):** Executive KPI cards (`Total Drawings`, `Received`, `Commented`, `Pending`, `Delay Min/Avg/Max`), breakdowns by `DRAWING STATUS`, `DRAWING TYPE`, `DISCIPLINE`, `LOCATION`, `LEVEL`, `CATEGORY`, and `LookUp Filter` schedule bucket slicer/chart, plus cross-sheet navigation/Google Sheet action buttons.
   - **Page 2 (`Table` - 14 visuals):** Detailed tabular drawing register with interactive slicers and URL links to source drawings.

---

## 5. Known Data Quality & Logic Bugs Identified
1. **Spelling Mismatch (`"Recieved"` vs `"Received"`):** `Inventory!I2` stores `"Recieved"`, whereas the sheet formula in column `AF` emits `"Received"`, causing status dimension join/filter mismatches.
2. **Missing Dimension Value (`"Pending"`):** `"Pending"` is absent from `Inventory[Drawing Type]`, causing pending records to fall into `(Blank)` in dimension slicers/visuals.
3. **Late Submission Classification Bug in `LOOKUP FILTER`:** Certain late submissions (`DELAY > 0`) are bucketed under `"On Time"` instead of overdue buckets.
4. **Refresh-Time Volatility:** Using `DateTime.LocalNow()` inside Power Query `DELAY` means metrics drift dynamically between refreshes rather than locking to a fixed reporting cutoff or persisted audit snapshot.
5. **Calendar Off-By-One (`Query1(#date(2024,4,1), #date(2026,3,31))`):** Produces **729 days** ending `2026-03-30` instead of inclusive `2026-03-31` (730 days).
6. **Formula Operator Bug in `R7`:** `R7` check in `AD` uses `>` instead of `<>`.
7. **Text Hygiene Issues:** Trailing space in `"CD Building "` and spelling typos such as `"Fromwork..."` and `"PLINTH BEEMS"` split dimension groupings across separate bars/rows.
