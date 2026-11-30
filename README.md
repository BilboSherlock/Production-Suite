# StudioBindahh

Write, plan and direct — for **screenplays**, **stage plays**, **two-column AV scripts**, **podcasts** and **photo shoots**. No install, no account, no build step.
Everything is saved privately in your browser (IndexedDB). Use **Backup**, or turn on **Sync** (Google Drive or a folder) to keep every project on all your devices automatically.

## Run it

- Double-click `Start StudioBindahh.bat` (needs Python), **or** run `python serve.py` and open <http://localhost:5173>, **or** open `index.html`. Starting it again while it is already running just opens the running copy; if port 5173 belongs to another program it picks the next free port and says so. The console also prints the address to open on a tablet on the same Wi-Fi.
- **Always open it the same way.** Browsers keep `file://` and `localhost` data separate. "Back up all" + Import moves projects between them.

## What's inside

| Area | What it does |
|---|---|
| **Script** | Screenplay and stage-play editors. Auto-formatting, character / location / time autocomplete, **bold / italic / underline** (`Ctrl+B/I/U`), **dual dialogue** (`Ctrl+D`), automatic **(CONT'D)** and **(MORE)**, **line notes** (`Ctrl+Alt+M`), **revisions** with `*` margin marks and coloured pages, **locked scene numbers** (new scenes become 4A, 4B…), outline with drag-to-reorder, find & replace, undo/redo, focus mode. Import Fountain, Final Draft (.fdx) and **PDF**; export Fountain, .fdx, text and PDF. |
| **PDF script import** | Drop in a screenplay or stage-play PDF (home screen, or Script → Import / Export). The reader works from each line's position on the page: it learns the script's own indents, strips page numbers, CONTINUED, headers and revision asterisks, rebuilds wrapped lines, merges speeches split by (MORE)/(CONT'D), rebuilds dual dialogue, reads the title page and keeps margin scene numbers. A review step shows the result, lets you fix any line's type and switch options before importing. Scanned PDFs need OCR first. Uses pdf.js (loaded once from a CDN, or put it in `js/vendor/` for offline use). |
| **Real pagination** | Pages are laid out in true Courier cells (55-line, 1.5"/1" margins), so the editor's page counts and page markers match the printed PDF. |
| **Story & treatment** | The development pack (logline, premise, theme, genre, tone, comparables, audience, one-page synopsis) with a completeness checklist; a scene-by-scene outline; a treatment written from the scene synopses (copy, download, print); daily word goals with streaks and a 14-day chart, and timed writing sprints that float over the script. |
| **Beat board** | A free-form canvas of story beats: drag cards anywhere, draw labelled arrows from cause to effect, pan and zoom, start from a beat-sheet template (Three-act, Save the Cat, Hero's Journey, Eight sequences), then send beats to the script as scenes. |
| **Corkboard** | Index cards for every scene: edit headings and synopses, colour-code, drag cards to reorder the script. Three views — Cards, Outline and a Plot grid of storylines × scenes — with A/B/C storylines on each card and filters by colour, storyline or character. |
| **Characters** | A profile per character (role, age, picture, want, need, flaw, wound, arc, voice) with numbers from the script (speeches, words, share of dialogue, scenes); a draggable relationship map; a dialogue chart and scene-presence strip. |
| **Breakdown** | Built around shared **elements**. Select words in the script to tag them; each tag is a *mention* that links to one element profile in Props & Wardrobe. Different phrasings of the same thing join automatically — “bright red sack” and “sack” become one element, while “blue sack” stays separate — and the selection palette offers “Same as an existing element?”. Plurals match (“mop” → “mops”, “knife” → “knives”). Per scene you get: a scene strip (location link, cast with profile links, shoot day, shots, frames), a quantity for every element, status and photo, **⋮ menu** (open profile, rename, merge, tag all mentions, remove, delete), **Tag all mentions in the script**, and for wardrobe & makeup a **cast-by-item grid** to say exactly who wears what in that scene. An **Element list** report shows every element across the script. |
| **Shot list** | Per-scene coverage with director's notes, reference images, shot tags, and the storyboard frame for each shot. See **Storyboard** below. |
| **Overview** | Project dashboard: progress tiles (script, schedule, shots, casting, props, wardrobe, tasks, budget), next shoot day, a “needs attention” list and upcoming tasks. |
| **OBS Studio** | Connects straight to OBS 28+ over its built-in WebSocket server (Tools → WebSocket Server Settings; no plugins). Every live desk gets an OBS panel: record and stream status with timecodes, start / pause / stop, scene buttons, live audio meters with mute, CPU, frame rate, dropped frames and disk space left in minutes, and the files OBS saved. Alerts for dropped frames, a full disk, a muted, silent or clipping mic, a lost stream, or OBS not recording while the desk is. On the podcast recorder, Record / Pause / Wrap drive OBS and OBS’s own buttons move the desk’s clock; markers carry the OBS timecode and become chapters in the recording (OBS 30.2+, Hybrid MP4); cutting to a camera switches to the scene of the same name, and cuts made in OBS are logged; the hand-off sheet lists the recording files. Settings stay on the device; the password is saved only if you ask. From a tablet, use the app (a secure web page can’t reach another computer). |
| **Command palette (Ctrl+K)** | One box for everything: find and jump to any scene, character, person, role, prop, wardrobe item, task, location, shoot day or breakdown tag (plural-aware), open a section, or run a command (backup, print, sync, theme, sidebar…). On the home screen it searches projects and offers new / import / samples. |
| **Interface** | Project switcher at the top of the side menu; collapsible side menu (`Ctrl+\`, remembered per device); `Alt+1…9` jumps to sections; `?` lists every shortcut. **Settings → Appearance**: light / dark / system theme, seven accent colours, and side-menu style. The whole look is built from design tokens in `css/design.css`, so every section shares one visual language. |
| **Lookbook** | Mood boards of reference images, colour swatches and notes. Drag images in, make a board per character or location, print, or send a board to the pitch deck. |
| **Schedule** | Stripboard or **calendar**; drag scenes onto days; auto-schedule by location; **cast-unavailability and double-booking warnings**. |
| **Call sheets** | Generated from each day; print to PDF; **Email** dialog builds the message and recipient list. |
| **Reports** | **Day out of Days**, one-liner, character report, **continuity chart and costume plot**, **props by scene**, and the **Daily production report** (one per shoot day: times and hours worked, scenes completed/partial/not shot, pages and setups, ahead/behind total, incidents, equipment, media; pre-fills from the shot list). CSV and print. |
| **Casting** (a tab inside Cast & crew) | A board of roles with candidate cards: headshots, ratings, audition and callback dates, notes. *Cast this actor* adds them to Cast & Crew and call sheets. Printable casting sheet. |
| **Tasks** | Kanban board (To do / In progress / Blocked / Done) with drag-and-drop, departments, assignees, due dates, overdue flags, scene links, list view, CSV and print. |
| **Pitch deck** | One click builds a deck from your project (cover, logline, synopsis, characters, look & tone, team, budget). Edit slides, choose a theme, present full-screen, export a 16:9 PDF. |
| **Cast & crew** | Table or card view with **full profiles**: photo, identity, contact, representation, emergency contact, wardrobe sizes / skills / kit, dietary needs, deal and rate, unavailable dates, paperwork checklist, notes, and the scenes and days they work. Printable profile sheets. |
| **Props & wardrobe** | The element manager. Every item is a profile: photos, **“also called” names** (the phrases used in the script), category, status, source, vendor, cost, continuity and care notes, plus a **per-scene editor**: which scenes it appears in, the quantity in each, and — for wardrobe — **which characters wear it in which scene**. Merge duplicates (select in Table view, or from an item), see wardrobe **by character**, and pull everything into the Budget. Feeds call sheets, cast profiles, search and reports (props & wardrobe by scene, costume plot, element list). |
| **Locations** | Location cards with permits and photos. |
| **Blocking & cues** | Top-down stage diagrams with animated frames, and a lighting/sound cue sheet. |
| **Undo everywhere** | Ctrl+Z / Ctrl+Y (or the top-bar buttons) work in every section, not just the script. |
| **Drafts** | Script → Drafts: save named drafts, compare any draft with the current script (pages, scenes and words, scenes added / removed / changed), restore with one click. One is saved automatically each day you write, and before imports and character renames; restoring saves your current script first. |
| **Rename / merge character** | Cast & Crew → Rename / merge (or from a cast profile). Changes the name everywhere at once — script cues and mentions, cast profile, casting role, wardrobe and prop assignments, breakdown tags, stage blocking — and merges two characters into one if you pick an existing name. |
| **Budget from rates** | Budget → Build from rates: cast and crew lines come from the rate on each profile × the days they are actually scheduled (Day out of Days), and location fees from each location's daily cost × days used. Re-running updates, never duplicates. |
| **Data safety** | Deleting a scene never silently destroys its shots, tags or frames: you're warned, Ctrl+Z restores them, and *Backup → Clean up unused data* removes leftovers only when you say so. |
| **Backups** | *Backup → Download this project* (or *Back up all*) saves a **`.studiobindahh`** file: compact (images are stored as raw bytes, once each, and the rest is compressed — typically a quarter to a third of the old .json size), **lossless** (the app reads the file back and checks it matches the project exactly before saving it) and **checked** (every part carries a checksum and the file records its own length, so a cut-off or damaged file is always noticed). Importing a damaged or cut-off backup — new or an older `.json` — recovers everything up to the damage as a new project marked *(recovered)* and says what was lost. *Download as plain JSON* is still there for other tools. Saves on the device only report *saved* once the browser has committed them, a full disk is reported, and folder-sync files are checked after each write. |
| **Sync** | The cloud button. **Google Drive**: sign in once and every project is kept in a “StudioBindahh” folder in your Drive and synced automatically on every device signed in to the same Google account (see *Google Drive sync* below). **Folder**: mirror every project to a folder you pick (OneDrive, Dropbox, Google Drive for desktop, network share); Chrome / Edge on a computer. Either way only changed projects are sent, a project changed in two places asks which version to keep (whatever the devices’ clocks say), a project deleted on one device is removed on the others (Google Drive), and a damaged or half-uploaded file is never applied. |

## Industry standards (all offline)

**Screenplay**
- **Omitted scenes** — keep their number and print as OMITTED; restore from the outline.
- **Locked pages & A-pages** — Script → Revisions → *Lock pages*: every page keeps its number; added text becomes 12A, 12B. *Export → Print revised pages only* sends just what changed, on coloured paper.
- **Watermarked PDFs** — Export → *PDF with watermark…* stamps a recipient name on every page.
- **TV acts** — an *Act Break (TV)* element (Ctrl+8) with page break, for teasers, cold opens and act outs.
- **Story structure** — Corkboard → *Story structure*: Three-act, Save the Cat, Hero's Journey or Eight sequences, with target pages versus where beats actually land.
- **Draft compare with redlines** — Drafts → Compare → *Redline* shows word-level inserted / deleted text for any scene.
- **Table read** — the speaker button reads the script aloud with a different voice and pitch per character.
- **Import** Fountain, Final Draft, PDF, and Highland / zip archives.

**Stage**
- **Front matter** — character list, setting, time and running time print after the title page.
- **Act.scene numbering** (1.1, 1.2, 2.1) and proper heading parsing for stage scenes.
- **Calling script / prompt book** — pin each cue to a line; the calling script shows STANDBY and GO in the margin, with page numbers, and prints.
- **Rehearsal, tech, dress and performance days** with matching call sheets and reports; the performance report records house open, curtain up/down, interval and running times.
- **Character / scene chart** (with entrances and exits), **costume change report** (flags quick and on-stage changes), and a **pre-set & strike list** (how each prop gets on stage).
- **Scaled set plans** (width × depth in m or ft, unit grid, scale bar, position read-out) and **camera, light and boom** icons with a field-of-view cone for film overhead diagrams.

**Production**
- **Shoot-time estimates** per scene, **company moves**, and a day-length warning on the stripboard.
- **Split scenes over several days** — on the stripboard, a strip's ⋮ menu → *Split across days…* cuts a scene into parts by page (in eighths), each with an optional note ("wide coverage", "close-ups"). Every part is its own strip (marked *pt 1/2*, dashed edge) that you drag to its own day; a day holds one part of each scene. Page counts, time estimates, call sheets, the daily production report and the live dashboard count only that day's part, while cast, props and Day out of Days treat the scene as working on every one of its days. Change the split or *Merge parts back into one* from the same menu.
- **Sides** — print the script pages for any shoot day from the Schedule or call sheet.
- **Script supervisor** — a take log per shot (circle / NG / alt, camera and sound rolls, timecode, notes), camera report, sound report and continuity log. Circling a take marks the shot done and feeds the daily report.
- **Budget** — account codes, above / below the line, fringes, contingency, a **top sheet** and **actuals against budget**.

**Formats & series (all offline)**
- **Two-column AV script** — New project → *Two-column AV script*: Segment headings, Video (left), Audio (right), On-screen text and Music/SFX. Pairs sit side by side, paginate and print in 28-character columns, and import / export as a **CSV** (Segment, Video, Audio). Plain-text export is two columns too.
- **Multi-camera sitcom format** — Script → Title page → *Sitcom (multi-camera) format*: double-spaced dialogue, ALL-CAPS action, underlined headings and “SCENE A, B, C” lettering that restarts each act. Works with acts, locked pages, omitted scenes, dual dialogue and revisions.
- **Series & episodes** — *Series bible* (Project section): make any project an episode, then **New episode** (optionally carrying over cast, casting roles and locations). The bible — premise, tone, rules, world, writers’ notes, characters with arcs, season arcs — is shared by every episode, plus an **episode guide** (S01E03, loglines, pages) you can print. Episode number appears on the title page and home screen. A podcast show already holds all its episodes, so there the bible is simply the show's bible (no linking or episode guide).
- **Lined script** — Script supervisor → *Lined script*: pick a slate, drag down the script’s right margin to draw its coverage; solid = on camera, dashed = off camera, labels show the slate and circled takes. Lines stay attached to the script text as you edit, move across page breaks, and print.
- **Podcast & Audio suite** (New project → *Podcast & Audio*, or the sample on the home screen)
  - **A whole show in one project** — every episode lives in the same project and save file. The episode switcher in the header picks the episode you are working on (each device remembers its own); the rundown, script, guests, sponsors, gear, notes, story and recorder all follow it, while cast, locations, budget and settings belong to the show. **Show & episodes** (under Project) plans them all: a **pipeline board** (Idea → Research → Booked → Recorded → Editing → Scheduled → Published), a searchable **list**, a **release calendar** with a release schedule (weekly, fortnightly…), gaps, overdue releases and the next free slot, a **Hosts** roster (any number of hosts and regulars; each episode follows the regulars or has its own line-up; guests are booked per episode, any number or none) and a **bin** that keeps deleted episodes for 30 days. Episodes, specials, bonus episodes, trailers and standalone pieces; plain (#12) or season (S02E05) numbering. A new episode starts from the open one's format — its rundown shape, sponsor slots, video plan, gear and music cues — without its content. Older podcast projects become a one-episode show when opened, and separate projects in the same series can be **combined into one show** (the originals are kept until you delete them).
  - **What the show keeps across episodes** (Show & episodes → Guests, Sponsors, Ideas, Library) — a **guest list** with a booking status (idea, contacted, confirmed, appeared…), contact details and profile, every episode each guest is on and whether their release forms are signed; book a guest onto an episode in one click (their profile is copied in), add a guest from an episode with *Guest list*, or collect everyone already booked. **Sponsor deals**: reads sold, the rate and dates, where each read is placed, recorded and published, and what is left to place and to invoice. An **ideas backlog** for topics, guest and episode ideas, which also offers the tangents parked during recordings; send an idea to an episode's rundown when its time comes. A **library** of episode templates (start a new episode from one) and recurring segments (save one with ☆ on a segment; add it from the rundown's *From the show…* menu).
  - **Post-production & publishing** (each episode's *Post-production* and *Publish* tabs) — a **guest kit** to send a remote guest (when, the studio link, a sound — and for filmed shows, picture — checklist, the topics and optionally the questions; mark it sent). A **question bank** for the whole show: save a guest's questions to it, add from it to any guest, tag and search it (Show & episodes → Library). A **track sheet** for the editor (every mic, remote recording and camera, filled from the line-up, with file names, sync offsets and status) together with the problems, sync claps and markers from the live desk. The **transcript**: open or paste subtitles (SRT / VTT) or text from Descript, Riverside, Otter or YouTube; rename speakers, see who talked how much, search, fix lines, make clips and chapters from any line, and export it clean (no ums) or as subtitles. **Chapters** can be edited (or started from the transcript) and are checked for what podcast apps and YouTube reject; **clips** are tracked from idea to posted, with the words said for captions. A **publish checklist** per episode — edit and master, words and art, release, spreading the word — ticks itself where the app can tell, takes steps of your own, sets the release date and marks the episode published; the show's board shows each episode's progress.
  - **Show format** — *Structured rundown* (timed segments in order), *Freeflow conversation* (topics to get to in any order, each marked Must cover / Nice to have / If there's time, with a target episode length) or *Scripted* (the script carries the words; the rundown is the outline). Recorded as *Audio only* or *Filmed (video + audio)*.
  - **Episode rundown** — timed segments with running cumulative clock, target durations, talking points, attached audio drops and a recording clock that shares its session with the live desk. Freeflow shows list topics by priority and warn when the must-covers won't fit the target. Templates: interview (45m), co-hosted panel (60m), solo deep dive (25m), freeflow conversation (60m), freeflow roundtable (90m) and filmed multi-cam interview (45m). CSV export and quick summary copy.
  - **Filmed podcasts** — a *Cameras & set* tab (cameras with shot, operator, lens and card length; aspect ratio, resolution, ISO recording, social-clip format; set, lighting, wardrobe and thumbnail notes), camera and on-screen graphics notes on every segment, on-camera notes for guests, on-screen notes for sponsor reads, a camera & lighting starter kit, and video pre-flight checks on the live desk.
  - **Live recording desk** — record / pause, segment pacing (or, for freeflow, time left against the target and the must-cover topics still to come, tap any topic in any order, park a tangent for later), editor markers, pre-flight, problems and check-in. Filmed shows add camera switching (keys 1–9), clip in / out and sync-clap markers and card-full warnings. Wrapping writes an editor's hand-off (chapters from the recording, clips for social, cameras, sync point) into the daily report.
  - **Guest prep** — guest profiles with pronouns, remote recording links (Riverside, Squadcast, Zoom), timezone, discussion angles / question checklists, sensitive "no-go" topics and release status.
  - **Sponsor reads & ad copy** — pre-roll, mid-roll, post-roll tracking with promo codes, vanity URLs, mandatory talking points, scripted copy and one-click copy.
  - **Show notes & chapter generator** — compiles YouTube / Spotify chapter timestamps (from the actual recording when there is one, else the rundown), a clip list for social, guest links, sponsor codes, video link and tags into ready-to-publish notes.
  - **Scripted audio drama editor** — Scene/Segment, Speaker, Delivery/Mic direction, Dialogue, Sound Effects (SFX), Music cues, Audio clips/tape and Sponsor reads with typing auto-triggers (`SFX:`, `MUSIC:`, `CLIP:`, `SPONSOR:`). Exports to Fountain, plain text and PDF with speech-speed runtime calculation (~140 WPM).

**Contacts & settings**
- **Global contacts** (home screen → *Contacts*) — one address book of cast / talent and crew, shared by every production. Add people with full profiles, import / export (JSON, CSV). In any project, *Cast & crew → Import from contacts* copies the people you tick into the project; *Save to contacts* (or the button inside a profile) adds a project's people back, updating anyone already saved.
- **Inventory** (home screen → *Inventory*) — everything you own, shared by every production: gear (with make, model, serial, value, condition, where it is kept and full specs), music and artwork (with licence terms and expiry) and anything else. **Book gear** into a project or out on a loan; a **booking calendar** shows each item month by month, coloured by project, with clashes (more booked than you own, or broken gear booked) in red. Bookings made for a project's shoot days follow those days when the schedule changes, follow renames, and are dropped when the project is deleted. Each item can carry **planned upgrades** — what you would get if the chance came up, why, the cost and a priority — collected on one *Planned upgrades* list with totals. In a photo shoot's or podcast's *Gear & rentals*, **From inventory** adds owned gear to the list and books it; each linked row shows whether it is booked or clashes, and its booking follows the row's quantity and is removed with it. The inventory travels in the *Back up all* file (merged on import); it is not synced through Drive or a folder yet.
- **Settings** (home screen → *Settings*, or *Customize tabs* inside a project) — show or hide any section, with one-click presets for **Film & TV, Stage, Video / AV, Photography** and **Writing only**. Set it for every project or for just one; hidden sections keep their data.

**Photo shoots** (New project → *Photo shoot*, or the sample on the home screen)
- **Shoot brief** — client, concept, mood, objectives, usage & licensing, deliverables list and approval stakeholders; prints as a one-sheet.
- **Setups & looks** — each look / lighting set-up (“Hero beauty — Studio A — Morning”) with location, slot, estimated time, concept, notes and talent. Setups drive the schedule, call sheets, breakdown, budget and reports.
- **Photo shot list** — frames per setup with subject, format, camera & lens, lighting, wardrobe, props, hair & makeup, reference image and a hero flag. Track each frame from *Planned* to *Delivered*, as a list or a drag-and-drop status board. CSV and print.
- **Set & lighting** — top-down diagrams with strobes, softboxes, umbrellas, reflectors, flags / V-flats, backdrops, talent marks and cameras.
- **Run of show** — a timed plan for each shoot day (hair & makeup, setups, moves, breaks, lunch, wrap), built from the schedule and re-flowed as you edit; flags a day that runs past wrap.
- **Gear & rentals** — categorised kit list with rental house, day rate, days, pick-up / return and status; pack list and rental-order printouts; one click sends costs to the Budget. Photo shoots and podcasts share this one section (a podcast's gear is the open episode's, with an audio starter kit and, for a filmed show, a camera & lighting kit).
- **Releases & permits** — model releases, minor consent (generated from date of birth), property releases, permits, insurance and usage agreements, with signed / expiry tracking.
- **Selects & approvals** — import frames as small previews, rate 1–5, pick / reject, colour-label, link to shots and track retouch → client review → approved. Keyboard viewer, filters, contact-sheet print, CSV and *Copy picks* for your editing software. Full-size files stay on your drive.
- The Overview (tiles and attention list) and Reports (*Shot status*) understand photo projects too.

**Budget & finance**
- **Dashboard** — total budget, spent, committed, remaining and forecast at a glance, with an on-track / at-risk / over-budget status, budget-vs-spend bars by category, spend by month, biggest overruns, top vendors and a “needs attention” list.
- **Budget sheet** — editable categories (above / below the line, fringeable, colour-coded) with collapsible sections, account codes, quantity × unit × rate, live totals, line details (vendor, due date, forecast override, notes), keyboard navigation, search and an over-budget filter. Lines created from cast / crew rates, locations, props, wardrobe or gear are tagged *auto* and update on **Sync from production**.
- **Expenses** — a ledger of everything paid, invoiced or committed (POs and bookings), each tied to a budget line (or contingency), with vendor, reference, method and an optional receipt photo. Filter, bulk-assign, duplicate; import a bank / card statement CSV.
- **Forecast** — every line shows budget, actual, committed, estimate-to-complete, forecast and variance; mark a line complete or override its forecast.
- **Additions & rules** — fringes, tax / VAT, insurance, agency or production fees and contingency as percentages (of any slice, or a running total) or fixed amounts, applied in order; expenses can be drawn against contingency.
- **Top sheet, cost report, detailed budget, ledger, cash flow** — all printable; CSV export / import of lines.
- **Cash flow & funding** — monthly spend (actual, committed, forecast) against funding drawdowns, with a balance that flags shortfalls.
- **Versions** — save snapshots, mark one as the approved baseline (shown as “vs approved”), compare with today line by line, restore. **Lock** the budget once approved so only expenses change.
- **Budgets (home screen)** — every project’s budget, spend, forecast and status in one table, totalled per currency.
- Category templates for Film & TV, Stage, Photo shoot and Blank; older budgets migrate automatically (actuals become opening expenses).

**Live production dashboard** (Produce → *Live dashboard*)
- Runs a shoot day in real time: a big clock, an **ON TIME / BEHIND / AHEAD** status with a live **forecast wrap**, scenes and pages done, shots circled, open problems and daylight left (from the call sheet's sunset).
- **Now & next** cards with a running timer for the scene being shot; one tap to *Start*, *Complete*, *Delay* or *Move to another day*.
- **Live schedule** — a timeline of the day: planned bars (outline) against actual and forecast bars, company moves, lunch, a NOW line, sunset and wrap markers. Click any scene for actions: log a delay, reorder, move to the next or a new day, drop it, edit actual times.
- **Alerts** that update as the day moves — meal break due or overdue, forecast past the call-sheet wrap or the day-length limit, short turnaround before the next call, exterior scenes finishing after sunset, cast not yet on site for the next scene, and suggestions of which scene to move to recover time.
- **Problems log** (category, severity, owner, scene) — resolve, monitor, or turn into a task; **Tasks** for today with one-tap progress and a quick-add; **Cast & crew check-in** (called → arrived → on set → wrapped, with lateness flagged); an **activity log**.
- Everything feeds the **daily production report** (first shot, lunch, wrap, scene status, incidents). **TV mode** fills the screen for the production office.

**US / UK standards** (project option — chip in the top bar, or *Standards & formats*)
- One switch changes terminology (Wardrobe ↔ Costume, Script supervisor ↔ Continuity, Daily production report ↔ Daily progress report, General crew call ↔ Unit call, Calling script ↔ Prompt copy, Intermission ↔ Interval, Per diem ↔ Subsistence, camera / sound report ↔ sheets), date and clock format (12-hour ↔ 24-hour, MM/DD ↔ DD/MM), paper (US Letter ↔ A4 — scripts re-paginate and print to the chosen size), units (feet ↔ metres, with set plans converted), currency, fringes ↔ employer on-costs, sales tax ↔ VAT, union and department lists.
- Working-time defaults (day-length warning, meal break, turnaround) follow the region and drive the schedule, run of show and live dashboard; they are typical defaults, editable per project.
- Pick the default for new projects in Settings, or per project when creating it. Clock, paper, units and currency can each be overridden.

**Live collaboration** (Share button in the top bar; *Join a session* on the home screen)
- **Start a session** from any project: pick your name and a session code (auto-generated, e.g. K7M-9QX-4TP-2WD), and choose whether people who join can edit or only view. Others on the **same Wi-Fi or network** open the address shown (like `http://192.168.1.20:5173`), choose *Join a session* and enter the code. They can also paste your address into *Join a session* from their own copy of the app.
- **Live editing** — changes from everyone merge in real time: script text, scene order, breakdown, shots, schedule, budget, tasks and every other section. Two people editing the same line is settled automatically (last change wins) and everyone ends up with identical data; if someone drops off the network, their device catches up when it reconnects.
- **Presence** — see who is in the session, what section each person is in, and in the script, a coloured marker on the line each person is editing. A built-in chat sends messages to everyone.
- **Roles** — the host can switch anyone between *Can edit* and *View only* at any time, or remove them. View-only guests see everything live but cannot change anything.
- **Secure by design** — the host's computer answers other devices only while a session is open. All project data and chat are encrypted in the browsers with a key derived from the session code (AES-256 + HMAC); the code itself is never sent over the network, every request is signed, wrong codes are rate-limited, and the server only relays encrypted bytes. Only people with the code can read or change anything. (Use it on a network you trust, since the page itself is served over plain HTTP.)
- Requirements: the host runs StudioBindahh through `Start StudioBindahh.bat` (or `python serve.py`) and keeps it open; on first run Windows may ask to allow Python through the firewall for private networks. Guests need only a browser. Undo is switched off during a session so nobody undoes other people's work — use Drafts or budget Versions to go back.

**Contacts & shot tags**
- **Flexible contacts** — a contact can be cast, crew or both, hold several positions (department and role), and carries a list of **credits** across productions that fills in when you save a project's people to contacts. Importing lets you choose *as Cast* or *as Crew* and the position for that production; the same person can be in a project in both roles.
- **Shot tags** — coloured tags (Hero, VFX, Stunt, Drone, Insert, Pickup, Green screen…) on every shot in the Shot list and Photo shot list. Tag one shot or many at once (*Select shots*), filter by any or all tags, rename, recolour, merge, assign a department, and see a *Shots by tag* report; tags appear in CSV and print.

**Storyboard — a concept tool first**
- **Frames are free.** Sketch a story without any script or shot list: frames live in your own named **Sequences** (“Opening”, “The chase”…), by scene, or on a **Filmstrip** with running time. Tie a frame to a scene and a shot whenever you like — or never. *Build* makes frames from your scenes or from your shot list, and **Create shots from frames** goes the other way (size, angle, movement and description come across; linked shots can stay in sync).
- **Frame studio** — a full editor on a large pasteboard: layers (image, drawing, text) you can **move, scale, rotate, flip, crop, copy / cut / paste (Ctrl+C / X / V, across frames), duplicate and reorder**, with opacity, numeric X / Y / W / H / rotation, and Fit / Fill / Centre. Paste or drop in images, zoom and pan the pasteboard, onion-skin the previous frame, thirds guides, undo / redo, PNG export. Pen, eraser, line, arrow, rectangle, ellipse and text tools.
- **3D distort** — pin any layer by its four corners (or use the tilt up/down, tilt left/right and perspective sliders) so a drawing lines up with the room, floor or horizon; cropping and drawing keep working on a distorted layer.
- **Camera** — frame the shot with a camera box that can be moved, zoomed and rolled; give it an end position (B) for a **push in, pull out, pan, tilt or roll**, with easing and a live preview. Park oversized background art outside the frame and let the camera move across it.
- **Present & export** — the animatic plays the camera moves and holds each frame for its seconds; **Video** records the whole thing to a .webm file. Print, copy / paste whole frames, drag to reorder between sequences.

**Folded tabs & formats**
- **Tab folding** (Settings, or *Customize tabs* inside a project; global or per project): related sections share one menu entry with sub-tabs across the top — **Visualize** (storyboard, shot list, lookbook, blocking), **Breakdown** (breakdown, props & wardrobe, locations, gear), **Schedule**, **People**, **On set**, and more. Choose Off, Balanced or Compact, or fold hubs one by one.
- **Adapts to the format** — sections that make no sense for a format are hidden (no photo tabs in a film, no shot list or script supervisor on a stage play), and groups change with the format: on a stage play, Blocking & cues joins *Rehearsal & show*, Visualize becomes *Design*; on a photo shoot, it is *Look & lighting*, *Shoot day* and *Talent & crew*.

## Windows program and Android tablet app

The same app also runs as an installed **Windows program** (Tauri) and an **Android app** (Capacitor). The shells live in `native/`; the app itself is not copied by hand, so every change here reaches both.

**One-time setup** (already done on this PC): Node.js 20+, Rust with Visual Studio C++ build tools (Windows program), JDK 17 and the Android SDK (Android app). Then in `native/`, run `npm install`.

| | Command (in `native/`) | Result |
|---|---|---|
| Windows: try it | `npm run desktop` | opens the app in its own window |
| Windows: installer | `npm run desktop:build` | `native/src-tauri/target/release/bundle/nsis/StudioBindahh_1.8.0_x64-setup.exe` |
| Android: test build | `npm run android:build` | `native/android/app/build/outputs/apk/debug/app-debug.apk` |
| Both, for an update | `npm run release -- patch --notes "…" --publish` | see *Updating the installed apps* |
| Android: in Android Studio | `npm run android:open` | run it on the tablet over USB, or build a signed release |

**Put it on the tablet:** copy `app-debug.apk` to the tablet and open it (allow *install unknown apps* for your file manager once), or connect it by USB with debugging on and run `adb install -r app-debug.apk`. For a release build, use *Build → Generate Signed App Bundle / APK* in Android Studio and keep the key safe: updates must be signed with the same key.

**What is different in the apps**
- **Your data is separate** from the browser copies, as with any other way of opening it. Move projects in with *Back up all* → *Import*.
- **Saving a file** (backups, CSV, exports) opens a real *Save as…* dialog on Windows; on Android it opens the share sheet, so you can save to Files or Drive, email it, and so on.
- **Printing**: on Windows it prints as before. On Android it uses the Android print service (a printer, or *Save as PDF*).
- **Live collaboration**: the apps can **join** a session. **Hosting** still needs the PC server (`Start StudioBindahh.bat`).
- **Google Drive sync** is not available inside the apps: Google does not allow its sign-in inside installed apps. Use folder sync (Windows), or Backup and Import.
- **Updates** are built in — see below.

### Updating the installed apps

Both apps check for a new version once a day when they start (and on **Settings → Device → Check for updates**). When there is one they show what changed and offer **Update now**:
- **Windows** downloads the signed update, closes, installs it and opens again.
- **Android** downloads the new APK and opens Android's installer. You confirm it, and the app updates in place.
- Projects stay where they are. As always, a *Back up all* before a big update does no harm.

**Shipping an update** is one command in `native/`, once your changes are committed:

```
npm run release -- patch --notes "What changed" --publish
```

This works out the next version (`patch` 1.9.0 → 1.9.1, `minor` → 1.10.0, `major` → 2.0.0, or give an exact `1.9.3`). It then:
1. builds and signs the Windows installer and the Android APK;
2. commits and pushes the version bump;
3. publishes them as a GitHub release, which is where the apps look.

Without `--publish` it is a dry run: it builds everything into `native/release/v…/` and nothing leaves the PC.

**The signing keys** live in `%USERPROFILE%\.studiobindahh\keys`, outside the repository (made by `npm run keys`). **Back up that folder.** Windows only accepts updates signed with that key, and Android only updates an app signed with the same key. Without it, the installed apps would have to be uninstalled and reinstalled, which loses the data stored in them. Every Android build is signed with it, so even a test APK you install can be updated later.


## Google Drive sync

Sync → *Connect Google Drive*. Projects are saved as checked `.studiobindahh` files in a **StudioBindahh** folder in your Drive; open StudioBindahh on another device, connect with the same Google account, and they appear. Edits are sent a few seconds after you stop typing (and when you leave the app), and other devices pick them up within half a minute or as soon as they are opened. StudioBindahh asks only for the *drive.file* permission, so it can see the files it made and nothing else in your Drive.

**One-time setup (about 10 minutes).** Google requires every app that signs in to have its own *OAuth client ID*. It is free and it is not a secret:

1. Open <https://console.cloud.google.com/>, create a project (any name), then **APIs & Services → Library → Google Drive API → Enable**.
2. **Google Auth Platform** (or *OAuth consent screen*): app name *StudioBindahh*, your email; audience **External**; under *Audience → Test users* add every Google account that will use it (while the app is in *Testing*, only these accounts can sign in).
3. **Clients → Create client → Web application.** Under *Authorized JavaScript origins* add each address you open StudioBindahh from, e.g. `http://localhost:5173` and your https address (see below). No redirect URIs are needed.
4. Copy the client ID (`…apps.googleusercontent.com`) and paste it into Sync on each device — or put it in `GOOGLE_CLIENT_ID` at the top of `js/gdrive.js` once, so every device has it.

**Where it works.** Google only allows sign-in from **https://** addresses or **localhost**. On the computer running `serve.py`, open <http://localhost:5173>. A tablet reaching the computer over Wi-Fi uses a plain `http://192.168…` address, which Google refuses, so on the tablet open StudioBindahh from an https address instead: it is a static site, so any static host works (GitHub Pages, Netlify, Cloudflare Pages…). Add that address to the client’s origins. (Live collaboration still runs through `serve.py` on your network.) Each address keeps its own projects, so connect Google Drive on both and they fill each other.

**Sign-in.** Google signs the app out after about an hour without a fresh sign-in; the cloud button turns amber and one tap (*Sign in again*) carries on — no password unless Google asks. Nothing is lost while paused: changes are kept on the device and sent when you reconnect.

## On a tablet (tuned for the Lenovo Idea Tab Plus and other Android tablets)

- **Install it** — open the app in Chrome and choose *Add to home screen / Install app*: it runs full-screen, works offline, and the status bar matches the light / dark theme. Installing needs HTTPS (a hosted copy) or `localhost`; a plain `http://192.168…` address from `serve.py` still works in the browser, just without install / offline.
- **Device profile** — Settings → Device picks Automatic, Desktop or Lenovo Idea Tab Plus 12.1″ (2560 × 1600, laid out at 1280 × 800): each tunes the layout, touch targets and the live desk for that screen in landscape and portrait.
- **Live desk** — one dashboard for every suite (film, stage, photo shoot, podcast): clock and status tiles, alerts, now / next with everything linked to the scene (shots, cast check-in, needs, boards), a running order that fits the screen, and shared Problems, Check-in, Tasks and Activity panels. Nothing scrolls: panels fold and lists open with "Show all".
- **Touch layout** — switches on automatically for touch screens (or force it in Settings): bigger targets, an icon rail you can expand with the arrow at its foot, and a one-row top bar in portrait and split-screen.
- **Drag & drop by touch or pen** — press and hold a corkboard card's bottom strip, a stripboard strip, a task card, a storyboard frame or an outline scene, then drag. Lists scroll on their own near the edges; a quick swipe still scrolls.
- **Writing bar** — while the on-screen keyboard is up, a bar above it changes the element type, formats, adds notes and undoes. With the keyboard cover attached it stays out of the way and Tab / Ctrl shortcuts work as on a computer. The line you are typing is always kept above the keyboard.
- **Pen** — the storyboard frame studio uses pen pressure, ignores your palm while the pen is down, and erases with the pen's side button.
- **Screen stays on** — during the Live dashboard, a pitch-deck or storyboard presentation, and a table read.
- **Presenting** — swipe or tap the left / right of a slide; the floating bar has previous / next / Exit (no keyboard needed). The back gesture closes any open dialog or presentation.
- **Everything on one screen, no scrollbars** — `css/fit.css` + `js/fit.js` lay out every screen to fit, in landscape and portrait, inside the status bar and the gesture handle (safe areas):
  - **Tables** fit their columns to the width; the columns that don't fit go into each row's ▾ expander. A short table shows a page at a time with a pager (swipe to turn pages); a long one (three pages or more) scrolls by touch inside the screen, with no bar, a sticky header and group rows, and a fade at the bottom edge. A row you add, open or jump to is always brought into view. Scene groups fold.
  - **Card lists** (days, props, people, projects, shots…) page or scroll the same way.
  - **Settings → Device → Long tables & lists** switches long tables and lists between *Scroll* (the default) and *Pages*.
  - **Panels and cards fold** when the screen is full — the oldest or biggest first; the one you opened or are typing in stays open. On the live desk, folded panels pair up as tiles. On the call sheet, folded sections become a row of chips and a long section shows its rows a page at a time (printing always shows the whole sheet).
  - What is folded is remembered while you work: folds are only re-decided when the screen size changes, you change view, or you open or fold something yourself, so adding or editing a row never reshuffles the screen.
  - **Touch**: on a touch screen the text steps up a size (shared type tokens `--fs-xs` … `--fs-b` in `fit.css`), every small control (chip ×, pill, dot, pager button, expander) has an invisible touch area of at least 44 px, and folded cards and sections open from the keyboard (Enter / Space) as well.
  - Toolbars drop their labels to icons when they would wrap, and the rail tightens. Only the script editor scrolls (no bar, just a fade at the edge).
  - A view can opt out with `data-fit="off"` (or `"cols"` / `"nopage"` for tables), and opt in with `data-fit-list`, `data-fit-fold`, `data-fit-sections` or `data-fit-accordion`. Column priority can be set with `data-pri` on a header cell.
- **Speed** — the script editor sizes its lines natively (a 90-page script opens about 6× faster than before), unchanged sections are not re-saved when you switch tabs, and `serve.py` sends the app compressed with revalidation, so tablets on Wi-Fi load ~4× less data and the installed app opens from its cache when the network is slow.

## Writing notes

- Formatting uses Fountain-style markers: `**bold**`, `*italic*`, `_underline_`, `***bold italic***`.
- Dual dialogue: put the cursor in the second speaker's Character line and press `Ctrl+D` (adds ` ^`).
- Revisions: *Revisions → Start new revision*; every line you change from then on is marked and prints on that colour of paper.
- Unavailable dates (Cast tab): `2026-12-01, 2026-12-05..2026-12-07`.

## Files

`index.html` · `sw.js` (offline) · `manifest.webmanifest` · `serve.py` (local server + live relay) · `css/app.css` · `css/fit.css` + `js/fit.js` (fit-to-screen layout: tables, paging, folding, safe areas) ·
`js/core.js` (helpers, storage, formats, device) · `js/mvvm.js` (architecture foundation, see below) · `js/dnd.js` (drag & drop for every list, mouse and touch) · `js/layout.js` (rich text, pagination, print) · `js/history.js` (undo, revisions, numbering) · `js/elements.js` · `js/integrity.js` · `js/data.js` ·
`js/script.js` + `js/models/script.model.js` + `js/viewmodels/script.vm.js` · `js/cards.js` + `js/models/cards.model.js` + `js/viewmodels/cards.vm.js` · `js/breakdown.js` + `js/models/breakdown.model.js` + `js/viewmodels/breakdown.vm.js` (`js/elements.js` keeps the older tagging names) · `js/tags.js` · `js/shots.js` + `js/models/shots.model.js` + `js/viewmodels/shots.vm.js` · `js/sbrender.js` · `js/sbstudio.js` · `js/boards.js` + `js/models/boards.model.js` + `js/viewmodels/boards.vm.js` · `js/lookbook.js` + `js/models/lookbook.model.js` + `js/viewmodels/lookbook.vm.js` · `js/items.js` + `js/models/items.model.js` + `js/viewmodels/items.vm.js` (props & wardrobe) · `js/pitch.js` + `js/models/pitch.model.js` + `js/viewmodels/pitch.vm.js` ·
`js/schedule.js` + `js/models/schedule.model.js` + `js/viewmodels/schedule.vm.js` + `js/models/callsheet.model.js` + `js/viewmodels/callsheet.vm.js` · `js/people.js` · `js/locations.js` + `js/models/locations.model.js` + `js/viewmodels/locations.vm.js` · `js/profiles.js` + `js/models/people.model.js` + `js/viewmodels/people.vm.js` (cast & crew) · `js/casting.js` + `js/models/casting.model.js` + `js/viewmodels/casting.vm.js` · `js/contacts.js` + `js/models/contacts.model.js` + `js/viewmodels/contacts.vm.js` · `js/inventory.js` + `js/models/inventory.model.js` + `js/viewmodels/inventory.vm.js` (owned gear, bookings, upgrades) · `js/budget.js` + `js/models/budget.model.js` + `js/viewmodels/budget.vm.js` (`js/fin.js` keeps the older names) · `js/tasks.js` + `js/models/tasks.model.js` + `js/viewmodels/tasks.vm.js` · `js/reports.js` + `js/models/reports.model.js` + `js/viewmodels/reports.vm.js` · `js/dpr.js` + `js/models/dpr.model.js` + `js/viewmodels/dpr.vm.js` · `js/overview.js` + `js/models/overview.model.js` + `js/viewmodels/overview.vm.js` · `js/series.js` + `js/models/series.model.js` + `js/viewmodels/series.vm.js` ·
`js/stage.js` + `js/models/stage.model.js` + `js/viewmodels/stage.vm.js` · `js/takes.js` + `js/models/takes.model.js` + `js/viewmodels/takes.vm.js` · `js/lined.js` + `js/models/lined.model.js` + `js/viewmodels/lined.vm.js` · `js/livedesk.js` · `js/live.js` + `js/models/live.model.js` + `js/viewmodels/live.vm.js` · `js/photo.js` (Setups & looks with `js/models/setups.model.js` + `js/viewmodels/setups.vm.js`; Photo shot list with `js/models/photoshots.model.js` + `js/viewmodels/photoshots.vm.js`; Shoot brief with `js/models/brief.model.js` + `js/viewmodels/brief.vm.js`; Run of show with `js/models/runofshow.model.js` + `js/viewmodels/runofshow.vm.js`; Selects with `js/models/selects.model.js` + `js/viewmodels/selects.vm.js`) · `js/gear.js` + `js/models/gear.model.js` + `js/viewmodels/gear.vm.js` (gear & rentals, photo and podcast) · `js/releases.js` + `js/models/releases.model.js` + `js/viewmodels/releases.vm.js` (releases & permits) · `js/podcast.js` + `js/models/podcast.model.js` + `js/viewmodels/podcast.vm.js` + `js/show.js` + `js/models/show.model.js` + `js/models/showbook.model.js` + `js/viewmodels/show.vm.js` (shows & episodes, and the show's guests, sponsor deals, ideas, library and question bank) + `js/models/podpost.model.js` (guest kit, track sheet, transcript, chapters, clips, publish checklist) + `js/models/podlive.model.js` + `js/viewmodels/podlive.vm.js` · `js/pdfimport.js` · `js/search.js` + `js/models/search.model.js` + `js/viewmodels/search.vm.js` · `js/settings.js` + `js/models/settings.model.js` + `js/viewmodels/settings.vm.js` · `js/region.js` + `js/models/region.model.js` + `js/viewmodels/region.vm.js` · `js/sync.js` + `js/gdrive.js` + `js/models/sync.model.js` (sync: Google Drive or a folder) ·
`js/native.js` (Windows / Android app bridge; shells in `native/`) · `js/crypto.js` · `js/diff.js` · `js/collabcore.js` · `js/collabnet.js` · `js/collab.js` · `js/home.js` + `js/models/home.model.js` + `js/viewmodels/home.vm.js` (projects home, new project, import) · `js/models/savefile.model.js` (the .studiobindahh backup format) · `js/app.js` (router, sample projects, boot)
`tests/` (automated tests)

## Architecture (MVVM)

Every section is built in three layers. **Tasks**, the **Schedule** (stripboard + calendar), **Call sheets**, **Reports** (all report tabs), **Daily production reports**, the **Live desk** (film, stage, AV and photo), the whole **Podcast suite** (planner tabs and the recorder) **Budget & finance** (every tab plus the Budgets home screen), **Props & wardrobe** (cards, table, by character and the item profile) the **Script breakdown** (scene tagging, who wears what, the element list and the shared tagging rules) **Cast & crew** (cast and crew lists, cards, the person profile and the Casting tab), **Locations**, the **Shot list**, the **Storyboard** board (sequences, by scene, filmstrip; the drawing studio itself is unchanged), the **Lookbook**, the **Pitch deck**, the **Script editor** (every writing mode, with its own undo, drafts, revisions and import), the **Corkboard** (scene cards, outline, plot grid, storylines and the story-structure overlay), **Story & treatment**, the **Beat board**, **Characters**, **Gear & rentals** (photo shoots and podcasts, sharing its rules with the Podcast suite’s gear tab), the project **Overview**, **Releases & permits**, **Selects**, the **Run of show**, photo **Setups & looks**, the **Photo shot list**, the **Shoot brief**, the **Series bible**, **Blocking & cues**, the **Script supervisor** (take log and lined script), the **Projects home**, **Contacts**, the **Inventory**, **Settings**, **Search** and the **Region dialog** all follow it.

| Layer | Where | Does | Never |
|---|---|---|---|
| **Model** | `js/models/<feature>.model.js` | The project data and the rules that change or query it (pure functions on the project) | Touch the page, `Store` or UI state |
| **View model** | `js/viewmodels/<feature>.vm.js` (extends `ViewModel`) | One per screen: UI state (filters, mode), what to show (getters) and what the user can do (commands). Commands change data only through `commit()`, which saves, records undo and syncs live sessions, then redraws | Touch the page |
| **View** | `js/<feature>.js` → `Views.<feature>(root)` | Builds the page from the view model with `bindView(vm, draw)` and calls its commands | Edit project data directly |

Typing into a field calls a command with `{ quiet: true }` (saved, no redraw, so the field keeps focus). The rules are written out at the top of `js/mvvm.js`.

**Moving a section over:** pull its data rules into a model, its state and actions into a view model, write tests for both, then make the view call the view model. Add the new files to `index.html` (before the view) and `tests/index.html`, and bump `VERSION` in `sw.js`.

**Tests** cover the model and view-model layers (no browser needed):

- `node tests/run.js`
- or, with the server running, open `http://localhost:5173/tests/index.html`
