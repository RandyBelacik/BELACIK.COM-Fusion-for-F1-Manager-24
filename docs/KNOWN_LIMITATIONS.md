# Known limitations

## Data

| Limitation | Why, and what would change it |
|---|---|
| Meanings are checked on two careers of one game build (1.11.0) | Other builds may differ. Each import compares points with the game's own tables and lists tables and columns it does not know |
| Detail of a past season exists only if a save from that season was imported | The game deletes qualifying, practice, pit stop stages and transactions when a season ends |
| No lap or sector times, telemetry, fuel or tyre wear | The tables for laps and sectors were empty in all five states examined; a save made during a session was not available |
| No causes of retirements | No field was identified |
| Formula 1 only | Formula 2 and 3 results are in the save; the Data explorer shows them |
| 168 of 2,279 known fields have no established meaning, 853 are probable | They are marked as such everywhere they appear |
| Some names are shortened translation keys | The save holds a key instead of the text; the game's text files are not used |
| Disqualified and not started never occur for real saves | The result tables do not mark them, only retirements |
| Contract positions 6 and 7 are shown by number | Their meaning is not verified |
| The time before the career is incomplete and in part wrong | The game stores it that way ([SAVE_FORMAT.md](SAVE_FORMAT.md#the-time-before-the-career)). Contradictions are left empty, and nothing of it counts into a figure of the career |
| Real results before the career exist only for real people and constructors | They come from F1DB and are matched by birthday and name. An invented driver, or a real one whom a mod gave another name and birthday, has only what the save says. The file ends with the last season that was over when it was made (`until` in `lib/reference/f1db.json`) |
| A constructor under a new name has its own history from then on | F1DB lists Racing Point and Aston Martin, or Alfa Romeo and Kick Sauber, as constructors of their own. The save knows one constructor for both; the seasons of its final tables are followed, older ones only under the names found there. The game itself counts by name too (its Alfa Romeo has 170 races without Sauber), with one exception that Fusion follows: Toro Rosso is counted under AlphaTauri (`BEFORE` in `scripts/build-reference.mjs`) |
| The day of a real title is that of the last race of its season | The tables do not say when it was decided |
| Two careers started from one shared save cannot be told apart before the first race | They carry the same id, and only the races they have run differ. *Keep as another career* on the import page keeps them apart |
| Careers mixed up by an import before Build 0.1.196 stay mixed | Import the save again with *Replace a career*, the default |
| Careers imported before Build 0.1.190 show nothing from before the career, except the totals of drivers | Import the save again; the identical file is accepted once more |
| Careers imported before Build 0.1.30 lack the newer fields | Import the save again; the identical file is accepted once more |

## Analysis

| Limitation | Why |
|---|---|
| The analysis axis is the championship round | There is no lap data to go below it |
| Standings break ties by countback only | The game's further rules are not known |
| A comparison of two states says what changed, not when or why | Nothing is known between two saves |
| No overall rating of a car | No source publishes how much each part value counts; community tools use different weights |
| Part values are not converted into physical units | They are positions on a scale of the game. The save holds no force, power, air density or speed. The car page names what is missing for each |
| The drawing of the car is the same for every constructor | The save holds no shapes. It follows the dimensions of the 2022 to 2025 rules and is not a drawing of a real car |
| "Durability" is shown as stored | Sources disagree on its unit |
| What a part design was worth on track is not shown | The save holds part values and results, not the link between them; a single number would be a guess |
| Sponsor targets are not equally hard | The difficulty is chosen per race; AI teams nearly always use the medium one. The outcome is the game's own |
| The place in sprint qualifying is worked out | The save holds the stages of the session and no final list. The place is that of the last stage a driver took part in, and the grid of a sprint is not stored, so a penalty between the two would not show |
| Two saves are compared by names | Ids mean nothing between two careers. A driver or constructor renamed in one of them stands alone there. Two people with the same name are told apart by the date of birth |
| The Elo rating is a model | The step of 32 and the start of 1500 are choices of this project. Compared with teammates only, drivers who never shared a constructor are tied together through others, so a small difference between them says little. The window names how many pairs change places with another step |
| Points of another era compare scales, not history | They use the finishing places of the main races as they were. Sprints, bonus points and the rule that only the best results count are left out |
| Two seasons need not have the same circuits in the same round | *Same rounds* compares progress; the tab *Circuits* compares place by place |
| Rain is what the save marks as rain | It says that it rained in the race, not how long or how much |
| Grid penalties are not shown | The save lists them with team, car and reason, but without the race, so they cannot be put next to a grid. The Data explorer shows the table |
| 14 sponsor targets contradict the finish | In four races of the two careers examined the game counted a target as met although the car finished lower or retired. They are shown as stored and marked |
| The game's own season records can differ from totals of the results | They are shown apart and labelled; which sessions the game counts is not fully known |
| The console of the Core understands a fixed set of English words | It matches words to names, measures and fields, then thirty-three rules for everyday questions, and refuses the rest. There is no language model behind it |
| Distance between points inside a cluster of the Core has no meaning | Points of the same place and day are spread so that they do not cover each other. Values are in the files, not in the picture |
| Windows of the Core leave out what only a page can show | The drawing of the car, the data explorer, the printed report, range statistics and the settings of charts stay on their pages, which a window links to |
| Driver ratings, contracts, parts and buildings in a window are always the newest state | The save holds no older ones. A replay shows the results of its day; *Career states* compares the dates of imported saves |
| Places and outlines of circuits do not come from the save | The save names a circuit and nothing more. They are open data of the 78 real circuits that have held a race of the championship, and of five older or shorter layouts, found by the name. Any other circuit stands near the south pole of the globe and is drawn as a ring |
| Circuits of mods were not tested with a real save | The saves at hand hold the 26 circuits of the game. The published mods examined put a new circuit in the place of an old one and do not say whether the database is changed. Fusion reads the name where a mod wrote one; otherwise the visitor says which circuit it is (page of the race, or *Circuits* in the calendar of the entire career). That choice is a cookie: it names, it changes no stored value, and laps, length and lap record stay those of the save |
| No predictions, no machine learning | Planned (thesis 2.6, 2.7) |

## Operation

| Limitation | Why |
|---|---|
| Whoever has the private link has the workspace | There are no accounts. Accounts could claim a workspace later |
| Limits are per workspace, not per IP address | A client can open many workspaces. The hosting firewall would be the place to add a limit |
| Workspaces not opened for 90 days are deleted, a few at each import on the site | Storage of the free database plan. There is no scheduled job, so the exact day is not guaranteed |
| Copies for the Data explorer stay on one device | They are never uploaded, so they cannot follow the private link |
| Statistics are calculated on every request | Fast enough for the careers tested; a very long career may need stored aggregates |
| Charts made of rows have fewer settings than drawn ones | Colour, size of marks, row height and text size; they have no axes to switch off |
| Exported pictures follow the browser | Text is placed by the browser that exports, so two browsers can differ by a pixel |
| The picture of the Core needs WebGL 2 and a graphics processor | On a slow device resolution and glow are reduced; without WebGL 2 the index, files and console remain |
| The Core behind the pages is left out on narrow windows, with less data asked for and without WebGL 2 | It is decoration with a meaning, never the only way to something |
| A video of the Core is recorded in real time | The browser encodes it while it plays; on a slow device the picture is less smooth. Browsers without `MediaRecorder` have no button for it |
| Windows, own sets, words of the terminal and the way of layout are kept per browser | There are no accounts to keep them in. A link carries the windows, not their places |
| The Core loads the whole career at once | About 0.4 MB compressed for the largest career tested; a career of many more seasons would need loading in parts |
| No automated browser tests in CI | Browser checks are scripted but started by hand |
| Appearance, looks of charts, own colours, grid columns, density and recent pages are kept per browser | There are no accounts to keep them in |
