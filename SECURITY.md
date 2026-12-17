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

## How the application protects data

- **Saves never leave the browser.** A `.sav` file is parsed in a Web Worker; only the extracted
  career data is sent to the server, where it is validated again (Zod schemas, size and row limits,
  database constraints) because the browser is not trusted.
- **Private workspaces.** Each visitor's careers belong to a workspace opened by a secret link
  (128 random bits) stored in an httpOnly, SameSite=Lax cookie. Every database query is scoped to
  the current workspace, including lookups by id, so guessing an id in a URL shows nothing.
- **No secrets in the client.** The database connection string exists only on the server; the
  repository contains no credentials (`.env*` and save files are ignored by git).
- **Kill switch.** `DISABLE_WEB_IMPORTS=1` makes a deployment read-only.
- **Retention.** Workspaces that are not opened for 90 days are deleted.

Known gaps (no accounts, no IP rate limiting) are listed in
[docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).
