# Security policy

BELACIK.COM Fusion is a public web application that accepts files from anyone, so security reports
are welcome.

## Reporting a vulnerability

Please do not open a public issue for a vulnerability. Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository. Include the build number from the site
footer, the steps to reproduce and what an attacker could gain. You will get an answer within a
week; fixes are released as a new build.

## Scope

In scope: the application code in this repository and its production deployment.
Out of scope: denial of service by volume, findings that need a compromised device or browser,
and the third-party services it runs on (Vercel, Neon), which have their own programmes.

## What is stored and where

| Data | Where | How long |
|---|---|---|
| The save file | Nowhere on the server. It is read in your browser | Until the tab is closed |
| A copy of the save, only if you tick the box while importing or open a file in the Data explorer and keep it | Your browser (IndexedDB), at most 12 files | Until you delete it there or clear the site's data |
| The extracted career: results, drivers, teams, contracts, ratings, finances and the other fields listed in the [data dictionary](docs/DATA_DICTIONARY.md) | Database | Until you delete the career. A workspace that was not opened for 90 days is removed by the next import on the site |
| File profile: names of tables and columns, number of rows and distinct values, smallest and largest number of a column. No text; for the player's own tables only counts and a short checksum | Database, the newest five imports of a career | As above |
| File name, size, SHA-256, time and result of each import | Database | As above |
| The workspace key | httpOnly cookie | 90 days, renewed by every import, search and use of the private link |
| Last season viewed, table columns, recently opened pages | Your browser | Until you clear the site's data |

Some names in a save can be typed by the player, and these are uploaded because the results need them: a created driver,
a renamed driver or staff member, and a custom team, whose name is also the first name of the career. The player's
profile name, logos and in-game mail are not read. No account, e-mail address or tracking is involved.

**On a shared computer** anyone using the same browser profile can open the workspace and the local copies. Delete the
copies in the Data explorer and clear the site's data when you are done.

## How the application protects data

- **Private workspaces.** Each visitor's careers belong to a workspace opened by a secret link (128 random bits) that is
  kept in an httpOnly, SameSite=Lax cookie. Every database query is limited to the current workspace, including reads by
  id, so guessing an id shows nothing. The link is the key: whoever has it can read and delete the workspace. Opening
  someone else's link asks first if this browser already holds careers in another workspace.
- **The browser is not trusted.** An uploaded dataset is limited to 4 MB compressed, 32 MB decompressed and 2 million
  values, counted before it is parsed. Every list has a maximum length and a dataset at most 250,000 records. It is
  validated in full (Zod schemas, references, database constraints) and can only create game careers.
- **Files are never executed.** A save is recognised by content, decompressed with limits and opened as a copy in memory
  by SQLite compiled to WebAssembly. SQL in the Data explorer is limited to one read-only statement, runs on that copy in
  the visitor's own browser, and never reaches the server.
- **Response headers.** Pages cannot be framed, load no plugins and send no full address to other sites.
- **Logs without content.** A failed import logs the kind and place of the error, not the values of the query.
- **No secrets in the client.** The connection string exists only on the server. `.env*` and saves are ignored by git.
- **Kill switch.** `DISABLE_WEB_IMPORTS=1` stops imports. Visitors can still delete their data.

Known gaps (no accounts, no limit per IP address) are listed in [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).
