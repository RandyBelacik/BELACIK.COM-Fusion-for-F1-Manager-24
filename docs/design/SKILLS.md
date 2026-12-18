# Design skills used for the Build 0.1.20 revision

Record of the agent skills that were evaluated, installed or used, and why. Skills are instructions for the
AI assistant that worked on the project; none of them is part of the application or its dependencies.

| Skill / pack | Source | Vetting | Decision |
|---|---|---|---|
| frontend-design 1.1.1 | Anthropic, github.com/anthropics/claude-plugins-official `plugins/frontend-design` (Apache-2.0) | Full SKILL.md read: Markdown only, no scripts, hooks or servers | Applied in this revision; install offered |
| VectorLab UI/UX Skills 1.0.0 | Anthropic Directory, community (reviewed listing) | Skill-only, no remote servers; no public upstream repo to read | Install offered; used only if enabled |
| UI/UX Behaves 1.5.0 | Anthropic Directory, community | Skill-only, no remote servers; no public upstream repo to read | Install offered; used only if enabled |
| A11y Enforcer 1.0.0 | Anthropic Directory, community | Skill-only, no remote servers | Install offered; used only if enabled |
| Design (knowledge-work-plugins) | Anthropic | Duplicates skills already available (design critique, design system, accessibility review, UX copy); bundles remote connectors | Not installed (duplicate) |
| Data | Anthropic | Bundles remote warehouse connectors; dataviz skill already available | Not installed |
| WebAbility, Axe Accessibility | Community / Deque | Need remote MCP servers | Not installed (unnecessary external service) |
| Design System Builder (UXKIN) | Third party | Paid remote service | Not installed |
| Already available and used | design-skills: design-critique, design-systems, accessibility-audit, interaction-design, ux-writing; design: design-critique, accessibility-review; dataviz | — | Used by the design team and the independent critic |
