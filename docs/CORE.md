# The Core

`/core` shows one career as a single body: every entity is a node, every stored row is a record that ties nodes
together, and a console answers questions about them. It is the start of the application after an import. Nothing in it
is estimated, and no language model takes part.

## Data

| Part | Source | Size on the careers tested |
|---|---|---|
| Career | Every table of the database that belongs to the career, read by `services/core.ts` (`careerGraph`) | 17,000 to 26,000 points |
| Archive | The fields of the save with their meaning, state of knowledge and use, from the registry and the profile of the file (`careerArchive`). The Archive formation needs a career imported since Build 0.1.30; otherwise the list of the examined saves is shown and the file panel says so | about 2,300 fields |

The browser gets both from `/api/core`, which answers only for a career of the visitor's workspace. The graph is a plain
shape (`lib/core/types.ts`): nodes with facts, and record sets with named fields. Everything after that runs in the
browser on this shape alone and is tested without a database.

## Formations

The same points in five arrangements. In each, position has a meaning; it is written under the name of the formation.

| Formation | Reads |
|---|---|
| Reactor | Around the ring: date. Each band of field lines is a constructor, hot where it scored. Inside: every dated record. Column: the present state |
| Vortex | Height: finishing place, winners at the tip. Around the axis: date. The floor holds records without a place |
| Cortex | Clusters are constructors with their drivers, staff and designs. A record sits between the things it ties together |
| Helix | Top to bottom: date. One strand is the track, the other everything off it, each rung a race weekend |
| Archive | One dot for each field of the save, by subject. Pink: read by Fusion. Blue: not read |

Light adds up, so where many points share one spot each is dimmed by the number of its neighbours; brightness of a crowded
spot says that there are many records, not how many.

Within these rules a point is spread by a fixed pseudo-random offset, so that records of the same day do not cover each
other. **Distance inside a cluster therefore has no meaning**, and no value should be read off the picture. Values are in
the files.

## Files, findings and exploration

- A click on a node opens its **file**: facts, the things it is linked to and by how many records, and the records
  themselves. A record opens too and names its table. Every file links to the ordinary page of the thing.
- Everything opened, asked or cleared is a step in the history of the browser: *Back* in the panel and in the browser do the same.
- What is open stays open while other pages are visited: a link from a page adds to it. A reload keeps only what the address names.
- The built Core is kept in memory. Coming back shows it at once and asks the server again; it is built anew only if the career changed.
  The address names the thing or question in view and can be shared inside the workspace.
- **Findings** are rules over stored records (`lib/core/signals.ts`), such as the longest run in the points. Each states its
  rule, lights up the records it rests on, and stays silent without enough of them.
- The index counts which things were opened; *Drift* goes to one that was not. The count is kept in the browser.
- The timeline replays the career; only records up to the chosen date are drawn. Files and answers keep covering the whole
  career, and the panel says so while the picture stands at an earlier date.

## Console

`lib/core/ask.ts` matches words to names, measures and fields of the career. The answer always says how the line was
understood. **A line is answered whole or refused**: when one word has no meaning, or a measure does not know the season,
circuit or person asked for, the console names that part and offers the line without it. Nothing is dropped silently.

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
| `<name> > <name>` | Shortest chain of records between two things |
| `my team points this season`, `last race winner` | Words that stand for something of this career |
| `most wins in the rain`, `sprint wins`, `wins at spa` | Weather, sprints and circuits as conditions |
| `results grid>10 position<=3 sort points desc` | Any field of any kind of record |
| `money team!=<name>` | Everything but one |
| `money sum amount by team` | Count, sum, average, minimum or maximum by any linked thing |

It understands English only, one question at a time, and only what is stored. A real assistant would need a language model
behind an API key with running costs; that is a decision of the owner and belongs to thesis chapter 2.6.

## Drawing

`components/core/gl.ts` draws points and lines with WebGL 2 without a library; Three.js would cost about 135 KB for what
is two shaders and a blur. `marks.ts` writes the labels on a second canvas and keeps them off the panels.

- When frames take longer than 34 ms for a while, the resolution falls first, then the glow goes, then the resolution again.
- A button holds the picture still; then nothing is drawn until something changes. *Motion: Off* and `prefers-reduced-motion` stop the turning and every transition. A hidden tab draws nothing.
- Without WebGL 2 the index, the files and the console work and a line says why the picture is missing.
- The canvas is hidden from screen readers. The index, files, findings and console hold the same content as text and work with
  the keyboard.

Keys: `1` to `5` formation, `` ` `` console, `Space` replay, `D` drift, `C` colour, `H` panels, `Backspace` back, `Esc` clear,
arrows turn, `+` and `-` change the distance. Single keys can be switched off in the manual of the Core.

## The ring on other pages

Driver, constructor, race and season pages and the overview carry a ring of the reactor in their head (`lib/core/field.ts`,
`components/core/field-figure.tsx`), drawn on the server as SVG from stored main races. What a loop means is written beside it.

| Page | Around the ring, clockwise from the front | Size of a loop |
|---|---|---|
| Driver, constructor | Every race of the career by date; a race not driven stays a gap. The season in view is bright | Finishing place; not classified is small and broken |
| Race | The starting grid | Finishing place; the podium is bright |
| Season, overview | The rounds of the calendar | Podium, the winner outermost |

## The reactor of the landing page

`public/demo/core.json` is the graph of the fictional demo career, written by `npm run docs:screens`. No real career
is ever published there.
