# The Core

`/core` shows one career as a single body: every entity is a node, every stored row is a record that ties nodes
together, and a console answers questions about them. Over the picture stand windows with the tables and charts of the whole
application, so that it can be used from here alone. It is the start of the application after an import. Nothing in it
is estimated, and no language model takes part.

## Data

| Part | Source | Size on the careers tested |
|---|---|---|
| Career | Every table of the database that belongs to the career, read by `services/core.ts` (`careerGraph`) | 17,000 to 26,000 points |
| Archive | The fields of the save with their meaning, state of knowledge and use, from the registry and the profile of the file (`careerArchive`). The Archive formation needs a career imported since Build 0.1.30; otherwise the list of the examined saves is shown and the file panel says so | about 2,300 fields |

The browser gets both from `/api/core`, which answers only for a career of the visitor's workspace. The graph is a plain
shape (`lib/core/types.ts`): nodes with facts, and record sets with named fields. Everything after that runs in the
browser on this shape alone and is tested without a database.

`lib/core/build.ts` is the only place that turns rows into nodes and record sets. The server gives it rows of the database;
during an import the browser gives it the career it has just read (`from-dataset.ts`). A test compares both, also on a real save.

Two things do not come from the save, and both are open data with their sources in [RESEARCH_SOURCES.md](RESEARCH_SOURCES.md):

- the places and outlines of the circuits and the dots for the land (`geo.ts`, written by `scripts/build-geo.mjs`), for the globe and the tracks, found by the name of the circuit (`lib/tracks.ts`), so circuits of mods have theirs too;
- the real results before the career (`lib/reference/f1db.json`, written by `scripts/build-reference.mjs`). They hang beside the graph and never among its records, see
  *The entire career*.

## Formations

The same points in fifty arrangements. In each, position has a meaning; it is written under the name of the formation. The bar at the top, the keys `,` and `.` and the
gallery (`V`, *All*) change between them; the gallery shows each as a small picture of this career with its meaning.

| Formation | Reads |
|---|---|
| Reactor | Around the ring: date. Each band of field lines is a constructor, hot where it scored. Inside: every dated record. Column: the present state |
| Vortex | Height: finishing place, winners at the tip. Around the axis: date. The floor holds records without a place |
| Cortex | Clusters are constructors with their drivers, staff and designs. A record sits between the things it ties together |
| Helix | Top to bottom: date. One strand is the track, a ribbon with the winners on its upper edge, the other everything off it; the race weekends stand in the axis |
| Globe | The circuits at their places on Earth. Each spire: the race weekends held there, the oldest at the ground, winners in its axis. Inside: what has no place |
| Wall | Across: every race weekend. Down: every driver who raced, by points, then the constructors. The brighter, the better the finish. Right of the last round: records without a date |
| City | Each district is a constructor, the best scorer in the middle. Each tower is a driver there: one floor per race, the later the higher, thicker by its points. In the streets: what the constructor did, by date |
| Dial | One ring per season, the oldest inside, January at the top. Within a ring: the finishing place, winners outside. The same angle is the same day of the year, so seasons can be compared |
| Ridge | Across: race weekends. Into the depth: drivers, the best at the back. Height: points of the race. In front: the constructors and what is dated |
| Space | Every race result between three axes of your choice out of twelve: date, round, season, finish, grid, places gained, points of the race, points in the championship, overtakes, driver, constructor, circuit. The lines follow each driver from race to race. A result that lacks one of the three stands outside; the line under the axes says how many have all three |
| Collider | One disc per season on a common axis, the newest in front. In a disc: the day of the year around it, the finishing place from the middle outwards, winners at the axis. The coil around holds everything else by date, the rod in the axis the present state |
| Crown | Around the ring: date. Height: the points of the season so far, so the line on top leads the championship. Every season begins at the ring. Inside: the constructors, on a scale of their own |
| Tree | Upwards: seasons. Each direction is a constructor, and a bough grows outwards from January to December. Leaves: results, the better the higher above the bough. Trunk: the present state. Roots: before the career |
| Orbits | Every sun is a constructor, the best scorer in the middle. Its drivers circle it, one turn is the whole career. Whoever changes sides flies across. The rim: race weekends |
| Hourglass | Above: the place on the grid. Below: the place at the flag, winners at the axis. Around: date. Each line is one race of a driver; one that ends nearer to the axis than it began gained places |
| Tracks | Every circuit as its outline, with a layer for each race held there, the oldest at the bottom. Along it: the order at the flag, a twenty-second part of the lap for each place; on the inner line the order in qualifying. Inside: retirements. The ring around a circuit: what happened in the weeks before its race |
| Galaxy | Every spiral arm is a constructor, winding outwards from the first day to the last. Across an arm: finishing place, with the winners on its raised edge. In the middle: the present state |
| Tunnel | Into the depth: date, the first race at the mouth. Around the wall: finishing place, clockwise from the winner at the top. The more points, the further from the wall. The light at the end: the present state |
| Bloom | Every petal is one driver in one season, the champion first and then in the order of the table. Its length: points. From base to tip: the rounds. On the rib: wins; towards the edge: the later places. The newest season stands in the middle |
| Aurora | Every curtain is a constructor, the best scorer at the back. From left to right: date. Its rays are as high as the points of the weekend. The dots in it: results, winners at the top |
| Nova | Every result leaves the middle. Around: date. From top to bottom: constructors, the best scorer on top. The better the place, the further out. The rays: points of a constructor at a weekend |
| Knot | The career as one cable that is tied into a knot, from the first day to the last. Each strand on its skin is a constructor, hot where it scored. Inside: results, the winners at the core of the cable |
| Fountain | Every race of a driver is a jet from the middle. Around: date. The better the place, the higher it rises and the further out it lands. On the ground: the results |
| Pyramid | Every step is a finishing place, with the wins at the top and the retirements at the foot. Around each step: date. The higher a line climbs, the better the race |
| Ladder | Across: date. Height: the place in the championship after that weekend, the leader on top. Into the depth: constructors. Every season starts again |
| Web | On the rim: every driver who raced, clockwise by points. A result stands on the line towards whoever finished right ahead, a winner outside the rim. Upwards: date. Where the web is dense, two met again and again |
| Sun | Every ring is a season, the oldest inside. Its sectors are the constructors, as wide as their share of the points. Within a sector: date clockwise, a bar for the points of every weekend, and the results, better places outside |
| Funnel | From the grid at the rim down to the wins: finished, in the points, on the podium, won. As wide as the number who got that far. Around: date |
| Balance | To the right: finished ahead of the teammate, to the left behind, as far out as there were places between them. From top to bottom: constructors, the best scorer on top. Into the depth: date. In the middle: one of the two has no place |
| Lattice | Across: circuits in the order the career came to them. Into the depth: constructors, the best scorer in front. The bars: points of a weekend. The dots: results, as high as they were good. Side by side at a circuit: its visits |
| Pulse | Across: date. Upwards: places gained from the grid to the flag, downwards: places lost. Into the depth: constructors, the best scorer in front. On the level: started and finished in the same place, or one of the two is not known |
| Shell | A shell that grows with the career: along the spiral runs the date, the first race in the middle. Around it: constructors, a rib stands out where one scored. Inside: results, winners at the skin. At the mouth: the present state |
| Wings | Every feather is a constructor, the best scorer on top. Right wing: the driver who scored more for it that season. Left wing: whoever drove the other car. Towards the tip: better places. Across a feather: date. Its cloth: points of the constructor. The tail: the present state |
| Colosseum | Around the stands: date. Every row is a finishing place, winners lowest and closest to the sand, retirements at the top. The rays above: points of the constructors at that weekend. The wall outside: people, money and factory, a storey each. On the sand: the present state |
| Eight | Every season is one lap of a track that crosses itself, from January back to December, and the laps rise. The same spot is the same day of the year. Across the track: finishing place, winners on the left edge, with a wall of light as high as the points of the constructors |
| Medusa | Every thread is a driver, clockwise by points. From the bell downwards: date. The further out a thread swings, the worse the place. The bell: a panel for each constructor, by date from the rim to the crown, raised where it scored |
| Rosette | Every sector is a circuit, in the order the career came to them, its visits side by side. From the middle outwards: finishing place, winners inside. The outer rays: points of the constructors at that weekend |
| Hive | Every cell is a driver, the best scorer in the middle, the others around by points. Upwards: date, winding around the cell. The better the place, the wider the coil |
| Cascade | Across: date. The upper edge is whoever led the championship after that weekend. The deeper a line falls, the more points behind. Into the depth: constructors. Every season starts again at the top. The pool at the end: the present state |
| Abacus | Across: the place on the grid. Into the depth: the place at the flag, wins at the back. Every result is a bead on the pile of its pair, on a rod, so a high pile is what usually happens. On the line from corner to corner nobody gained or lost |
| Sheets | A weekend from left to right: practice, the parts of qualifying, its order, the sprint, the grid and the race, a sheet each. On every sheet: the place, the best on top, the newest weekend in front. Every thread is a car on its way from the grid to the flag, in the newest season |
| Comets | Every race weekend is a comet, its winner the head. In the tail: everybody else, as far back as they were seconds behind, then a step for each lap, then those who retired. Around: date. Across a tail: constructors. In the middle: the present state |
| River | Every constructor is a stream, from the first day on the left to the last. Height: its place in the championship after that weekend. Width: its points for each of the leader's. In the water: results, the better place on top. Every season starts again |
| Ropes | Every constructor is a rope and its two cars are the strands, the best scorer on top. Whoever finished ahead lies on top, so the rope turns when that changes. The more places between the two, the wider it is. Across: date |
| Arch | Around the arch: the age on the day of the race, the youngest on the left. Outwards: finishing place, winners on the outer edge. Into the depth: date. Without a date of birth: under the middle |
| Fan | Every driver starts in the same corner. Across: how many races they have started in this career. Upwards: the points collected in them, sprints included. The steeper a line, the faster it scored. Into the depth: drivers by points |
| Harp | Every string is a race weekend, by date from left to right, and as long as there were cars that finished. The beads: results, the winner at the top. On the ground below: retirements |
| Tide | Across: date. Above the level: every income, below it every spending, as far out as the amount is large. The water: what a constructor took in and paid around that day. Into the depth: constructors, the best scorer in front. The days of the ledger take most of the room, since a save keeps it for its running season only |
| Atom | Every orbit is a constructor and once around it is the whole career. The shells, from the inside: won, on the podium, in the points, finished, not finished. The core: the present state |
| Archive | One dot for each field of the save, by subject. Pink: read by Fusion. Blue: not read |

The time before the career is a family of its own, with a place outside the shape, because the axis of time begins with the career:
a tilted orbit around the reactor (clockwise by date, the better place inside), a root under the floor of the vortex (the winner at its tip), clouds outside the
constructors of the cortex, a coil above the helix, points under the ground of the globe at their circuits, a strip below the wall, the roots of the tree, layers under the
outlines of the tracks, and a place outside the others.
It is drawn only while it is shown, and never during a replay, the show or a single year.

The eight from *Pyramid* to *Pulse* (`lib/core/logic.ts`) are arguments: each asks one question of a result (how far did it get, who was right ahead, was it better than that of the teammate) and the answer
is its place. `tests/logic.test.ts` checks each rule. The eight from *Shell* to *Cascade* (`lib/core/halls.ts`, checked by `tests/halls.test.ts`) are places the career could stand in; both groups are filled by the same steps (`lib/core/fill.ts`). So are the ten from *Abacus* to *Atom* (`lib/core/ways.ts`, checked by `tests/ways.test.ts`), each of which shows one relation: grid to flag, session to session, gap, place in the table, teammates, age, pace of scoring, field, money, class of result. They and the seven from *Galaxy* to *Fountain* (`lib/core/figures.ts`) are placed only when one of them is first shown, as are the others outside of the first group (`onDemand` in `lib/core/layout.ts`).

Light adds up, so where many points share one spot each is dimmed by the number of its neighbours; brightness of a crowded
spot says that there are many records, not how many.

**Every record stands where it belongs.** A record with a date belongs to a race weekend (`weekendOf` in `lib/core/facts.ts`), so in *Tracks* it lies in the ring around the circuit of that weekend, and a finding about a moment
lights its record there. A record without a date belongs to the present and is ordered by family and constructor (`nowAt`). A finding about somebody writes the name at the record it is about (`standsOf` in `lib/core/stands.ts`).

Within these rules a point is spread by a fixed pseudo-random offset, so that records of the same day do not cover each
other. **Distance inside a cluster therefore has no meaning**, and no value should be read off the picture. Values are in
the files.

The wall, the dial and the ridge face the viewer, so they do not turn by themselves. The colour of a point says its family, its constructor, its result or
its year; a legend under the picture names the colours. Seven styles (plain, monitor, wire, dust, nebula, blueprint, blaze) change glow, size, lines
and pace, never a position.

## Windows

A window shows what a page of the application shows, worked out in the browser from the graph (`lib/core/screens`). There are 56 kinds:

| Group | Windows |
|---|---|
| Championship | Career, standings, results grid, calendar, race weekend, season log, driver, constructor, entire career of one of them, circuits, before the career, poster |
| Analysis | Qualifying and sprint qualifying, analysis of any measure by round, teammates, reliability, sponsor targets, comparison of up to four, two seasons, comparison with another save |
| Patterns | Title race, Elo rating, form, duels, grid value, order changes, points systems, balance of power, rain and safety cars, circuit form, streaks, ages |
| Records | Record book, within reach, on this day, perfect weekends, winning margins, rivalries, racecraft, two halves of a season, character of a circuit, nations |
| People | Contracts and market, driver ratings, staff, career states, lifetime records |
| Operations | Car values, car development, finances, facilities, board objectives, pit crews |
| Anything | Two measures against each other, any question as a chart, any records with every field |

- A window the career has no data for is not offered. One with too few races says how many it takes, and one that is empty for a season says so and names a season that has it.
- **One line names a window**: its name, then things, a year, a choice or a tab in any order, such as `standings 2026 constructors places`. The same line is
  typed, shared as a link (`/core?open=`), kept in a set and pinned. An unknown word refuses the whole line.
- Figures come from the functions in `lib/analytics` that the pages use, and a test compares them with the standings.
- **Layout** (`lib/core/windows.ts`): side by side, one large, columns or on top of each other; moved and resized by hand or with the arrow keys,
  put down into the bar, filled, up to twelve. A window dragged to an edge takes that half or corner. On a phone one fills the area and the bar changes between them.
- **Ready sets**: race control, garage, office, paddock, analyst, two seasons and record book. Own sets are kept under a name in the browser.
- Pointing at a driver, race or constructor lights the same one in every window and in the picture. A click opens its file, a row leads to its stored record.
- Charts have a crosshair with every value, a legend that isolates, zoom by dragging, and the numbers behind them as a table. Tables sort, search and keep the name
  in view. Everything can be saved as CSV or a picture, or copied as text or as a link.
- During a replay, or with a part of the career, the windows show the career as it stood on that day.

### The entire career

A save is looked at as a whole. Windows about the career (overview, standings, results of a driver or constructor, comparisons, patterns, records) count every season unless one is
chosen; a window about the running of a season (calendar, title race, qualifying, two halves) shows the newest and offers the others. The switch between them stands in the window, and
`standings entire career` or `standings 2027` says it in the line. The pages follow the same rule (`lib/context.ts`): *Entire career* in the top bar is the usual choice, a season is a filter that stays until it is let go.

**Entire career of a driver or constructor** (`screens/life.ts`) has a poster, every season, every race, the course of the figures, milestones, teammates or drivers, and circuits.

**What was before the career** (`lib/analytics/real.ts`, `earlier.ts`). A save keeps that time only as totals which the game shortens, so nothing in it says when somebody won for the
first time. Real people are therefore matched with the real results of [F1DB](https://github.com/f1db/f1db):

- A person is the same when the date of birth and the name are; a season is the real one only when its final table in the save agrees with the real table. A season that was played or changed
  by a mod keeps the data of the save, and an invented driver has no past but the one in the save.
- **Firsts, ages, milestones and lifetime totals count it, the figures of the career never do.** Max Verstappen's youngest win is that of Spain 2016 at 18, not his first win in the save.
- Streaks have both: *Career* and *Whole lives*. A run does not go over a season that nobody knows race by race.
- A count that is not known in full is a lower limit with a plus and its reason.
- *Real history* in the settings and on `/before`, or `save only` and `real history` in the console, switches it. In *Save data only* everything rests on the save alone.

### Following

A driver or a constructor can be followed: on their page, in their file in the Core or with `follow Hamilton` (`unfollow` lets go). The list stays in the browser (`lib/follow.ts`, twelve at
most) and is matched by name after a new import. Those who are followed carry a star in every table, are named in the Core while nothing is chosen, and stand on the overview with their place,
the last weekend, the last five races and the nearest round number (`lib/core/news.ts`). The nearest is the one with the smallest part still missing; nothing says when it will be reached.

### Records

The windows of this group and the page *Patterns and records* hold what a record book holds. A fastest lap is compared with the lap record the game itself stores for the circuit. Ties are
said, and a board on which more than three are level is left out. The definitions are in [ANALYTICS_METHODOLOGY.md](ANALYTICS_METHODOLOGY.md#records).

### Season log, posts and posters

- **Season log** (`screens/log.ts`, page `/log`): a season or the career of one constructor weekend by weekend, with start and finish of its cars, points and its place in the table afterwards. The page has room for an own note to each weekend; notes stay in the browser.
- **Post** copies a window as Markdown tables for forums, *Copy* as text for a message.
- **Poster** (`lib/core/poster.ts`, page `/poster`): a driver, a constructor, a race, a season or the career as one picture. `poster Hamilton city` names whom it is about and the design. The foot names the save
  and its date; the demo career stays labelled when the words are left out. What can be changed: design, format (4:5, 1:1, 9:16, 16:9, A series, 21:9, 3:1), ground, colour, size of the name, the line under it and up
  to six figures. Saved as PNG at twice or four times its size, or filmed while it draws itself; nothing is uploaded.

| Design | What a mark means |
| --- | --- |
| Wheel | A ray for each race, clockwise by date, its length the finishing place. Season and career: a line for each driver, the winners at the rim |
| City | A tower for each race with a storey for every place it was ahead of. Season and career: a storey for every win its winner had by then |
| Letters | A stripe for each race, read like text; the higher it fills the letters, the better the finish |
| Circuits | Each race as its circuit. One race: a line around the circuit for every lap, and the cars of the winner's lap where they were at the flag |
| Pulse | A line for each driver, best scorer in front, a peak for each good finish |
| Duel | Two through the same races; the distance is the lead in points. The rival can be chosen, teammates first |
| Climb | Points added up from race to race, sprints included |
| Spiral, Vinyl, Seeds, Stamps, Barcode, Score | A light, groove, seed, stamp, bar or note for each race; the larger, longer, fuller, stronger, broader or higher, the better the finish |
| Peaks, Aurora | A range or a curtain of light for each season, as high at each race as its result was good |
| Seal, Iris | A ray or a bundle of fibres for each race, clockwise by date, as long as its result was good |
| Orbits | An orbit for each season and a world for each race, as large as its result was good |
| Wings | A feather for each race, the first lowest; the left wing mirrors the right |
| Helix | Two strands through the races by date, a rung for each, lit as far as the share of the field it was ahead of |

### Patterns

The windows of this group read results together instead of one by one. The page `/patterns` shows the same windows without the picture. The formulas are in
[ANALYTICS_METHODOLOGY.md](ANALYTICS_METHODOLOGY.md#patterns); three need a word here:

- **Elo rating** is a model of this project and no value of the game. By default a driver is compared with teammates only, who had the same model of car. How far one
  race moves a rating (32) is a choice; the window says how many pairs of drivers would change places with half and with twice that step.
- **Points systems** apply the points of another era to the finishing places of the main races. Everyone would have raced differently under other
  points, so this compares scales and claims nothing about who would have been champion then. When the sprints alone make the difference, the Core says that instead.
- **Rain and safety cars** needs three starts of each kind, and shows how many there were.

### Two seasons

`2027 vs 2028` or *Compare seasons* (`lib/core/screens/seasons.ts`, page `/compare/seasons`) puts two seasons of one career side by side: a sheet of both, round by round, the
championship, who gained, line-ups, circuits, and every season in one table. By default only the rounds that both have run count, because a running season always loses
against a finished one. The switch *All of each* takes everything. In the picture the first season has the accent and the second its counter-colour.

### Two saves

*Compare saves* (`lib/core/versus.ts`, `screens/versus.ts`) puts a second career beside the one that is open: another career of the workspace, or a
save file. The page `/compare/saves` shows the same window without the picture. A file is read in the browser as at an import, made into
the graph there and never sent; it is forgotten when the page is closed.

- Things are matched by name, people by name and date of birth, races by season, name and date. "Alex" and "Alexander" are one person
  when surname and birthday agree. Ids are of no use between two careers.
- A race is **the same** when both saves hold the same finishing order. How many races are the same says whether two saves
  share a past, and the window says it in a sentence. Careers from one shared base save can share an id and no race.
- Totals count every race of a save, or only the races both have run. The default is every race when the two are states of one
  career, and the common races otherwise, because a longer career has more of everything.
- The season shown first is the newest that both have raced.
- Two drawings stand above the page. Lit are the races that the two do not share.

### Other drawings

A chart in a window or on the pages made of windows can be drawn in another way (`lib/core/drawn.ts`, `components/core/drawings.tsx`). Only what fits the meaning of the numbers is offered:

| Drawing | For | Reads |
|---|---|---|
| Heat | Several lines | A row for each, brighter where the value is higher or the place better |
| Small multiples | Several lines | A chart for each on one common scale, the others faint behind it |
| Ranks | Points | The order by points among those shown; whoever is level shares a place in the figures and stands below the other in the drawing |
| Stream | Points | All on top of each other; the width of a band is the points. Not for two seasons or two saves of one driver, which are no sum |
| Shares | Counts, points and money | An area for each, as large as its share |
| Fan | Bars from nothing | A ray for each, as long as its value |
| Flow | Grid to finish | A band for each way, as wide as it was often taken; pink gained places, blue lost some, grey stayed or retired |

A value that is missing is a gap in all of them.

## Choosing

- **Click** opens the file, a second click lets go. **Double click** opens the window of the thing; on nothing it comes closer to that place, and from there back.
- **Right click** on a point, or on any name in a window, lists what can be done with it.
- **Selection** (`lib/core/pick.ts`): `E`, or `Ctrl` and dragging, draws a frame; `Ctrl` and a click adds or removes one. The panel counts the selection by kind,
  driver, constructor, season and result; each count narrows it. It can be compared, opened as a table, isolated or saved.
- **A part of the career**: `Shift` and dragging on the timeline, or `from 2027-03 to 2027-06`.

## Closer

**The bar of shapes** (`shape-bar.tsx`) shows a drawn sign for each shape (`shape-signs.tsx`), the chosen one in the middle and the others smaller towards the ends. A pointer that rests
on one sees it as a small drawing of the open career before choosing. What a shape is and how it is read stands in the lower left corner for eleven seconds, not over the shape.

**In the hand.** Two fingers come closer and move at once; let go, the picture runs on and comes to rest. A double tap on nothing comes closer to that place, a second one leads back; a double tap
that stays down and pulls changes the distance with one finger. The gauge at the right edge (`depth-gauge.tsx`) comes up while the distance changes, names the steps at which more is written and can be pulled.
On a window higher than wide, shapes wider than high stand on their side, and those read from left to right get as small as it takes to see both ends (`ROLL` in `gl.ts`). A device that reports its
tilt without asking for a permission leans the picture a little (`lib/tilt.ts`); not with reduced motion.

**Light.** Lines are thin white-hot tubes in a fainter sheath of their colour, what is lit has the rays of a star, beams run outwards from the middle, and while the camera moves the picture is
exposed longer, so that light draws a trail. Bright places keep their colour and stop short of white (`uCalm`); *Shine: Full* in the settings lets them burn out. All of it belongs to the dark look and to the upper levels of quality; it adds no information and hides none. `GAIN` keeps thin shapes as bright to the eye as dense ones.
In shapes made of field lines the nine lines of a constructor carry a translucent cloth (`weave` and `VEIL` in `core/gl.ts`): almost clear from the front, shining along its edge, in the colour and with the dates of its lines. The mouse carries a light that
brightens what is near it and goes out when it rests.

**On a computer** the Core aims for 60 pictures a second: it gives up sharpness when a frame takes longer than 21 ms on average and takes it back at 18 ms. Where there is time to spare it draws more pixels than the screen has, up to 7 million. The reflection in the
floor is drawn for every second picture. These numbers are targets in the code; the speed on a graphics card has not been measured.

The wheel, two fingers, `+` and `-` or the buttons under the picture change the distance. The wheel comes closer to the point nearest to the
pointer, stepping back leads to the middle again, and `R` brings the usual view back. The camera comes up to 50 times closer (`CLOSEST` in `gl.ts`). The number between the buttons says how many times closer than usual
the camera stands; from ×1.5 the line below the picture says how many records are in view and from when to when.

From close up **one thing is in focus** (`lib/core/near.ts`): the driver, constructor, race, season or circuit nearest to where the camera came closer. Its records and threads stay in full light and get
their values, a few neighbours keep their names, and the rest steps back into the dark. The focus holds until something else is clearly nearer, so words do not jump about.

| Distance | What is written, *Calm* (the usual setting) |
|---|---|
| Usual | Names of the constructors or of what is chosen |
| ×1.5 | The thing in focus with its most telling line, and up to six names around it |
| ×2.3 | Values of its eight nearest records, such as `P3` or `$1.2M`, and four names |
| ×4 | Twelve values, three names, and what the record under the pointer holds |

*More* writes about twice as much, *Everything* names all points near the pointer and dims nothing. The choice stands with the look of the picture. What to write where follows research on labels
([RESEARCH_SOURCES.md](RESEARCH_SOURCES.md)): few at once, no overlap, and none that appears and disappears while the view moves.

Points stand apart as the camera comes closer instead of melting into one light. From nearby a thing is a disc with a ring that is closed as far as
its value goes; what lies out of the plane the camera looks at opens into a soft disc, as with a lens.

## What the Core shows of other places

- **A line being typed** (`lib/core/sense.ts`, `components/core/seek.ts`), in the console or in the search of the site, lights up what it means before `Enter`, and a line
  runs from the word to the point. Names come first; otherwise the line is asked as it stands. The status line says the same in words.
- **A name under the pointer**, in a window, a list or the search, is joined to its point in the same way. A driver or constructor under the pointer shows the last 16 races as bars.
- **A light** runs along the lines of what is chosen, from the first record to the last.
- **The timeline** names the day, the race and the number of records under the pointer and shows that race.
- **An answer** lights up in the order of its dates. A window that comes to the front sends one wave from the first thing it is about.
- Reduced motion and *Motion: Off* leave the light and take away the lines and waves.

## Files, findings and exploration

- A click on a node opens its **file**: facts, what stands out about it, charts, the things it is linked to and by how many
  records, and the records themselves. A record opens too and names its table. Every file links to the ordinary page of the thing.
- **Before the career.** `hide history` and `show history`, the box in the index and the setting are one switch for the whole application.
  History ties nothing in the career together: a seat of 2021 makes nobody a team mate of today, and `most wins` counts the career alone.
  `2021`, `finals 2021` and `pastresults 2021 position=1` ask for it by name.
- **Letting go.** A second click on the same thing, a click on empty space, the cross of its chip, *Clear* and `Esc` all let go. Every
  restriction (choice, year, hidden family, isolation, replay) has a chip above the picture with its own cross.
- `Shift` and a click on a second thing compares two of a kind, or finds the chain between two that differ.
- **Windows about it** stand in every file: what is open in one press.
- **What stands out** (`lib/core/about.ts`, `found.ts`) are rules for one driver, constructor, race, circuit, season or person. A click lights up the
  records behind it. The charts (`profile.ts`) use the metric functions of the pages.
- **Board**: things, questions and single records can be pinned with a note. The board lists what the pinned things have in common
  or the chain between them, and can be copied or saved as Markdown. Pins are kept in the browser, by content and not by row number.
- **Table**: whatever is open, as a window with every field of its records, sorted, searched and saved as CSV.
- **One year**: a year of the timeline alone. *Isolate* hides everything but the choice.
- Everything opened, asked or cleared is a step in the history of the browser: *Back* in the panel and in the browser do the same.
- What is open stays open while other pages are visited: a link from a page adds to it. A reload keeps only what the address names.
- The built Core is kept in memory. Coming back shows it at once and asks the server again; it is built anew only if the career changed.
  The address names the thing or question in view and can be shared inside the workspace.
- **Findings** are rules over stored records (`lib/core/signals.ts`, `found.ts`), such as the longest run in the points, the race that turned the grid around most or a title that sprints decided. Each states its
  rule, lights up the records it rests on, and stays silent without enough of them. Where a window shows more, the finding opens it.
- The index counts which things were opened; *Drift* goes to one that was not. The count is kept in the browser.
- The timeline replays the career; only records up to the chosen date are drawn, and the panel shows the last race and the championship
  as it stood on that day. Files and answers keep covering the whole
  career, and the panel says so while the picture stands at an earlier date.
- **Guided show** (`lib/core/story.ts`): the career in scenes, each a record or finding with its place in the picture lit. A season shows the first two of its table, in two colours, with their places, points
  and the course of both through the season. It has chapters: the seasons (the four newest also with the fight of the constructors and the race of the year), the drivers, the moments, what lies behind the results, and the present. `story of <name>` tells one driver or constructor instead. It is told as a film: the panels leave, words stand large on the picture, and each scene
  has a length of its own that can be held, skipped or gone back over. A scene stands as long as its words take to read, three a second, and at least 9.5 seconds; a title fight takes about a second for each round
  (`secondsOf` in `components/core/reel.ts`). Every kind of scene has a shape that fits what it says, and a move of the camera of its own; for a moment it flies to the circuit it happened at. `show shapes` goes through all shapes with their meaning; `ambient` does so without an end, with few words and each shape in a light of its own, for a screen nobody works at (the screen is kept awake while a show runs, where the browser allows it). `/core?show=career` and `?show=shapes` start either.
  Nothing of a scene is lit, counted or heard before the camera has arrived (`ARRIVES` in `lib/core/score.ts`, 2.6 s): lights, tones and figures share that clock. The constructors of a season have a picture of their own
  (`lib/core/field.ts`, `components/core/field-draw.ts`): the points of each after every round, sprints included, the first of the table as the one bright line and the own team as the second. The scale grows with whoever leads,
  names stand at the heads of the lines and never on each other, a dot is a race won, and the large figure is counted by the same line.
- **Light, lens and film** (`lib/core/film.ts`): ten lights, three lenses, and for the show also camera, pace, frame and words, kept in the browser. They change colour and perspective, never a position. Under any light but *Plasma* a colour
  in the picture no longer names a constructor exactly; labels and windows keep theirs. The soft light on the wall behind a scene has the colour of whoever the scene is about and stands for nothing else.
- **Sound** (`lib/core/score.ts` and `components/core/cues.ts` say what is played and when, `components/core/sound.ts` plays it): off until it is turned on. One switch for the whole site (`lib/heard.ts`): the button in the top bar, the key `M`, the settings, the button in the show and under a duel, `sound on` and `mute`; `volume 60` or the slider set how loud.
  Picture and sound read one list of moments and one clock: a light comes on in the picture at the second its tone is planned for, minus the delay the browser reports for the speakers. `use-sound.ts` looks 0.22 s ahead and forgets what was planned when
  the scene is held or moved. `tests/logic.test.ts` compares the moments of both. With real speakers it was not measured. Nothing is composed: in a duel the five lamps, every race (the higher the larger the lead, from the side of whoever took more points), a win,
  a change of the lead, the decision and every row at the end have a sound, the first side as a bell and the second as a plucked string; a chord that follows the chapter lies under each scene; a scene plays the results it is about as they light up, the better the place the higher the tone; a replay plays the lead of the championship.
  Outside of the show the Core is heard as well: a quiet chord for each shape at rest, a sweep to another shape, a tone at each distance of `depthOf`, and the last eight races of whoever is chosen (`callOf`). A day of the replay
  has a knock for every retirement, rain and safety cars (`dayHeard`), a race of a duel in which it rained has rain; where the save does not say, nothing is heard. A tab in the background is silent.
  All tones are of one scale and made in the browser; a recorded video carries them.
- **Listen** (`listen Hamilton`, or the menu of a point): every race of a driver or constructor as one tone and one light. With the sound on, a result that is pointed at has its tone too.
- **Duels** (`lib/core/run.ts`, `components/core/reel.ts`): two drivers, constructors or seasons run against each other, race by race. The guided show tells every season this way, an answer to
  `Verstappen vs Norris` and a window that compares two run beside their figures, and *Run it* or `duel Verstappen Antonelli` puts one in front, with a year for one season, `duel 2027` for the first
  two of a table and `duel 2026 2027` for two seasons. The address of a duel can be shared inside the workspace.
- **The arena** (`components/core/arena.ts`, `arena-view.tsx`): how a duel is drawn, in place of the Core. A room with one ground, two sides and a border between them, which stands as far from the middle as one side
  leads in points. As a race reaches its flag a light runs along the front to both sides, and on each side a pillar rises, as high as the points it brought, brighter for a win, with the place and the points over the newest. The blade of light on the border is as high as the lead. The camera travels with the front: it
  stands on the side of whoever leads, goes over when the lead changes, comes closer when it does, and stands lower in a close fight. A golden line under the wins of the leader
  fills as the points still to win melt down to the lead, and says how many are left. When it is full the title is decided: *Champion* stands over the horizon with the rounds that were left, and gold runs once through the pillars of the champion. Over the horizon the circuit of the round is driven once. It opens with both names over the whole width and five pairs of lamps. At the end the camera rises until
  every pillar lies as a row of a drawing, a row for each race. The lead that is written is always the difference of the two figures beside the names. The strip below holds the lead of every round and jumps to any of them, also by keyboard;
  *In the Core* takes the arena away and lets the same two run along their own lines in the Core, and so does taking the Core by hand. Lead changes, the decision and the last race pass more slowly. Reduced motion shows the end. While the arena covers the window
  the Core below is not painted. With a window over the whole width, as on a phone, the arena waits until the Core is seen again.
- **Picture and video** are made in the browser from the canvas, with the name of the career, the date and what is open written on
  them. The video needs `MediaRecorder`; the format is the one that the browser offers, MP4 first.

## Growing from a save

The import page shows the file before the career. Each dot of the first picture stands for a number of rows of one table (written beside it),
and a table lights up when the worker has read it. A computer reads faster than the eye follows, so at most 140 tables light up in a
second: the picture may lag behind the work and never runs ahead of it. Then the same dataset that is sent to the server is made into the Core in the
browser and grows by date in 14 seconds, with the whole championship of each day, drivers or constructors, as in a replay. With reduced motion both stand complete at once.

## On other pages

The first tab of a driver, constructor, race and season and the overview carry up to four notes or findings of the Core
(`core/core-notes.tsx`). They are computed in the browser when the strip comes near the window, from the same graph and rules, and
open the Core with the records lit. Global search answers a question of two words or more in its first line with the same console.

**The Core stands behind every page** (`components/core/deck.tsx`, `backdrop.tsx`). It is loaded after the page, on wide windows only, without names and dimmed, and lights what the page is about: a
driver in the colour of the constructor, a race, a season. A name under the pointer lights up in it. *Settings* switches it off; it also stays away when the browser asks for less data.

**The line at the lower edge** of every page is the console of the Core. A window it opens stands over the page, `Esc` puts it away, and the same windows are open in the Core. What
only the Core can do, such as a shape or a replay, leads there and is carried out.

Every page about the career has its place in the Core (`lib/core/place.ts`, checked by a test): *In the Core* in the top bar, or the full stop key, opens
the same content as windows. The global search lists the windows too.

## Console

`lib/core/ask.ts` matches words to names, measures and fields of the career. The answer always says how the line was
understood. **A line is answered whole or refused**: when one word has no meaning, or a measure does not know the season,
circuit or person asked for, the console names that part and offers the line without it. Nothing is dropped silently.

**Everyday words** (`lib/core/meant.ts`) come last: when a line is neither a name nor a query, thirty-three rules look for words such as *rain*, *in a row* or *still win the title* and open the window that answers.
`who can still win the title` becomes `title race`, and the console says so (*Read as: title race 2028*). Two years of the career in a line, such as `2026 or 2027`, open the two seasons side by side. The search
of the site and links do the same. A line that no rule knows is refused as before.

- A count of nothing is zero only for those who have records it could have counted. Otherwise the value is missing.
- When the save holds only a part of the career for a measure (qualifying and pit stops of past seasons are deleted by the
  game), the answer says for how many races it is stored.
- The figure at the top belongs to the first row, whose name stands under it; equal values are given as "2 level".
- In a comparison the longer side of a bar is the better one, so for places and retirements it is the smaller number.

| Line | Answer |
|---|---|
| `most wins 2025`, `average grid monza` | Ranking of a measure with filters |
| `<name> pit stops by race` | One constructor or driver, grouped |
| `<name> vs <name>` | Head to head over shared races |
| `2026 vs 2027` | Two seasons side by side |
| `who beats whom`, `longest streak`, `who is best in the rain` | The window that answers it |
| `<name> > <name>` | Shortest chain of records between two things |
| `my team points this season`, `last race winner` | Words that stand for something of this career |
| `most wins in the rain`, `sprint wins`, `wins at spa` | Weather, sprints and circuits as conditions |
| `sprint poles`, `<name> sprint qualifying by race` | Sprint qualifying: the place is that of the last stage a driver took part in |
| `results grid>10 position<=3 sort points desc` | Any field of any kind of record |
| `money team!=<name>` | Everything but one |
| `money sum amount by team` | Count, sum, average, minimum or maximum by any linked thing |

Some lines are commands (`lib/core/commands.ts`): `globe`, `only 2025`, `from 2026-05 to 2027-02`, `hide money`, `colour by result`, `style wire`,
`axes finish grid points`, `isolate`, `pin`, `pinboard`, `table`, `show`, `replay`, `grow`, `picture`, `video`, `clear`. Each also has a button, and none of them hides a question.

### Terminal

`` ` `` pressed twice, or the button beside the line, opens the terminal: every line with its answer, until the page is left. Rows are tables whose names open their
file, `bars`, `spark` and single figures are drawn, and all of it can be copied as text. The parts of a line have the colour of what they are (`inked` in `lib/core/shell.ts`): what opens, a measure, a name, a figure, what is
done with it; a word that cannot follow `|` is underlined. The rest of the likeliest line stands behind the caret (Tab or the right arrow takes it), and above the completions stands what the line would give. `Ctrl R` searches
the earlier lines, `Ctrl L` empties the terminal. Beside the last answer stands what can be done with it next (`onward`).

| Line | Does |
|---|---|
| `standings 2026 teams` | Opens a window |
| `race control` | Opens a set |
| `most wins \| chart` | Hands on what a line gave: `table`, `chart`, `text`, `csv`, `copy`, `count`, `pin`, `isolate`, `full`, `head 5` |
| `standings \| sort wins \| head 5` | Works on the rows: `sort <column> up`, `where wins > 3` (also `<`, `=`, `!=`, `has`), `last 5`, `reverse` |
| `results \| where grid > 10 \| average` | Adds up what is left: `sum`, `average`, `median`, `highest`, `lowest`, or prints `bars` and `spark`. A missing value is left out and counted, never zero |
| `!!`, `!stand` | The last line again, or the last one that began so |
| `secrets` | How many of the hidden lines were found (`lib/core/secrets.ts`). They joke, but every figure in them is read from the save |
| `standings; race; grid` | One line after the other |
| `let rivals = compare <name> <name>` | Keeps a line under a name; `rivals` runs it, `drop rivals` forgets it |
| `tile columns`, `close all`, `reopen`, `core` | Arranges, closes, brings back or puts down the windows |
| `keep as monday`, `desk monday` | Keeps the open windows and opens them again |
| `find ver`, `man standings`, `windows`, `status` | Looks up a name, explains a word, lists the windows, counts |
| `page finances`, `look light` | Goes to a page, changes the look |

While typing, lines are offered with a note on what each does. The arrows go through them and through earlier lines, and `Tab` completes.

It understands English only, one question at a time, and only what is stored. A real assistant would need a language model
behind an API key with running costs; that is a decision of the owner and belongs to thesis chapter 2.6.

## Idle mode and pulse

Both show stored records only, and both are quiet on purpose: they add nothing that has to be read.

- **Idle mode.** After 20 seconds without a movement, and only while nothing is open or chosen, the controls of the Core fade out and it goes through its findings: one stays for 9 seconds, 6 seconds lie between two.
  The records of the finding light up, a press on it opens it, any other movement brings everything back at once. The order is written in `lib/core/thoughts.ts`: first those that are followed, then those opened last (the line below says which of the two), then the
  rest; what was shown before on this device comes last. There is no language model: a finding is a rule with its records (`signals.ts`).
- **On a page** the same happens in the console line only, after 40 seconds and at most once a minute, beginning with what the page is about. On a phone, where the records are not loaded with a page, it does not. *Core behind the pages: Hide* ends it.
- **Pulse** (`lib/heart.ts`, `layout/heart.tsx`). Every 7 seconds a faint wave starts at the point of one finished race, from the first of the career to the newest and again from the start; the line under the picture names the race and its winner.
  The ray of the same race lights up in the seal in the top bar. A wave with a meaning of its own goes first. *Motion: Off* and reduced motion stop it.
- **Seal** (`lib/seal.ts`): a ring for every season from the inside out, a ray for every race clockwise in the colour of the constructor that won; the rays of the driver with the most wins of the season run through the whole ring.

## Drawing

`components/core/gl.ts` draws points and lines with WebGL 2 without a library; Three.js would cost about 135 KB for what
is a handful of shaders. `marks.ts` writes the labels on a second canvas and keeps them off the panels.

Every light in the picture belongs to a record. Lines are ribbons with soft edges. The glow is spread in five steps of half the size each, so it is tight and wide at once; the haze in the room and the reflection
in the floor are made of the light of the points and add none of their own. The Earth of the globe is the one body that is not data. Shapes that are read like a table (wall, dial, ridge, space, tracks, archive) have no blur.

- The places of all points in all shapes are calculated in a worker (`lay-out.ts`, `layout-worker.ts`) and handed over group by group; without a worker the page does it itself. `tests/core-layout-worker.test.ts` checks that both ways give the same places.
- Points and lines are smoothed in the shader, so nothing is drawn with several samples per pixel. The glow is kept in a format without transparency, with half the memory.
- Levels of quality lower the sharpness, the effects, the pieces a line is made of and, last, the glow. The time of the pictures decides, about twice a second, one to three levels at once,
  and the level is remembered in the browser. A held picture keeps every piece of a line. While the Core only turns, it draws about 80 pictures a second at most.
- Measured without a graphics card, in software: 14 to 17 pictures a second from about the first second on, before that change 2 to 4 for 19 seconds and then 6 to 10. A real graphics card was
  not measured.
- A picture at rest is drawn once more at full sharpness.
- A button holds the picture still; then nothing is drawn until something changes. *Motion: Off* and `prefers-reduced-motion` stop the turning and every transition. A hidden tab draws nothing.
- Without WebGL 2 the index, the files and the console work and a line says why the picture is missing.
- The canvas is hidden from screen readers. The index, windows, files, findings and console hold the same content as text and work with
  the keyboard.

Keys: `1` to `0`, `,` and `.` formation, `V` all formations, `` ` `` console and terminal, `Space` replay, `S` show, `D` drift, `C` colour, `H` panels, `P` pin, `B` board, `T` table,
`I` isolate, `E` selection frame, `W` menu of the windows, `A` arrange, `X` windows down or up, `Z` fill, `Q` close, `U` bring back, `[` and `]` next window, `O` what is open as a window, `F` full screen, `Backspace` back, `Esc` clear, arrows turn, `+` and `-` change the distance, `R` brings the view back. Single keys can be switched off in the manual of the Core.

## Share my Core

A picture of the Core with a career written on it, and a link that lets others put theirs beside it. Opened by *Share* in the deck, `share` in the console, the menu of a
driver or constructor, their pages and the overview, or by the address `/core?share=1` (`share=driver:5` for one of them).

**The studio** (`components/core/share-studio.tsx`, `share-draw.ts`). The Core itself sits for the picture: `pose()` in `gl.ts` gives it the size of the card instead of the
window, every frame is copied into the card and the words are drawn over it. So it can be turned, brought closer and changed (shape, colours, only what belongs to the one the
card is about) while the card is looked at. Formats: 4:5, 1:1, 9:16 and 16:9. The line of strokes below the name is the career: one stroke for each main race started, as high as
the points of the weekend with its sprint, white at the top for a win; a race without points leaves only its mark on the ground. Up to four figures are chosen from those that
exist; what has not happened is not offered. Saved, a picture has twice the size of its format; sent or copied it has the size of the format.

**The card** (`lib/share/card.ts`) is all that leaves the Core: name of the career or whatever is typed instead, name, kind and colour of the constructor or driver, date of
the save, number of records, and for each season year, place in the table, rounds and races, for each race the places of the cars (two at most) and the points of the weekend.
No money, no contracts, no names of the player. Compressed and written in 64 signs it stands behind the `#` of the link, which browsers do not send to a server: Fusion stores
nothing and could not read it. Ten seasons stay below 1,900 signs, so the link fits in a chat message (a test holds this). The PNG carries the same code in a text chunk
(`png.ts`); chat apps that make a new picture out of it drop it, the link does not depend on it.

**Reading a card** treats it as written by a stranger: a limit for the text and for what it unpacks to, every value checked, anything else refused as a whole, colours only as
six hexadecimal digits, names without control and direction signs and at most 60 characters, shown as text only. Nobody can know whether the figures of a card are true, and the
page says so.

## The film of the landing page

The landing page runs the Core of the demo career through six scenes as it is scrolled (`components/site/reel.tsx`): the reactor, the career growing by date, the title fight, the globe,
a line for questions that the demo career answers (`ask()`, in the browser), and all shapes to choose from. Each scene starts one window above the end of the one before
it (`margin-top: -100svh`), so the words take turns on one spot. A save chosen or dropped there is handed to the import page within the browser (`lib/dropped.ts`).

`public/demo/core.json` is the graph of the fictional demo career, written by `npm run docs:screens`. No real career
is ever published there.
