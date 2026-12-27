# Workout site: specification

Version 1, 23 December 2026. `CLAUDE.md` says which milestones are built. Items marked **[my call]** were chosen by Claude, not stated by the owner, and are easy to change before the milestone that builds them.

## 1. What this is

A personal workout website for one person, used mainly from an iPhone Home Screen. It covers kettlebell and calisthenics workouts, rowing-machine pieces and outdoor runs, and it shows progress over time.

**It succeeds if** the owner can start a saved circuit in a few taps, follow it from across the room, and see later whether they are improving.

**It fails if** it loses history, if a timer is wrong after the phone locks, or if logging takes longer than resting.

### Fixed limits

- Free to host. No Mac, no Apple developer program, no server of our own, no accounts. One free outside service, only for the widget: section 9c.
- All data stays in the browser on the phone, with export and import of everything from the first version that saves data (milestone 3).
- Works offline after the first load (milestone 8).
- The code is public. No workout data, real GPX files, names, email addresses or locations go in the repository.
- No GPS tracking, and no direct link to the watch, Apple Health or the rower.

### Not included

Social features, coaching, plans generated inside the site (section 3.9 covers asking Claude outside it), exercise photos or videos, nutrition, heart rate, lock-screen notifications, street maps, sync between devices.

### Owner's setup

| Item | Detail | Effect on the design |
|---|---|---|
| Phone | iPhone, iOS 27.2.1 | Screen Wake Lock works in Home Screen sites from iOS 18.4 |
| Computer | Windows laptop, used sometimes | Every manual step must work on Windows or the iPhone |
| Weights | Pounds. Two 25 lb and two 50 lb kettlebells | Weight picker offers 25 and 50, one bell or two, plus "other" |
| Other gear | Pull-up bar, bands | The starting library needs nothing else |
| Rower | Magnetic, 8 resistance levels. Monitor shows time, count, total count, distance, calories, count/min and scan | Count/min is stroke rate |
| Usual workout | 20-30 min. 4-6 movements in a timed circuit, about 5 sets with a break between. Each movement is 5-20 reps, then rest for what is left of its 30 or 60 seconds. Times vary by workout | The circuit block in section 5 is the default |

## 2. How it is built

**Approaches considered**

| Approach | For | Against |
|---|---|---|
| **Plain HTML, CSS and JavaScript modules (chosen)** | Nothing to compile or update. The published files are the source files | A little more hand-written screen code |
| A framework with a build step | Quicker for complex screens | Tooling that ages and breaks, which is hard for a non-developer owner |
| One single HTML file | Simplest to publish | Hard to test and change at this size |

**Layout [my call]**

```
docs/              the website; GitHub Pages publishes only this folder
  index.html  app.webmanifest  sw.js (milestone 8)  icons/  css/
  js/core/         calculations with no screen or storage code
  js/data/         storage, backup, starting library
  js/screens/      one file per screen
tests/             automated tests and made-up GPX files
tools/             local server, library builder
SPEC.md  CLAUDE.md
```

**Rules**

- No runtime dependencies, and no requests to other websites except to `firestore.googleapis.com` for the widget (section 9c). A content security policy in `index.html` enforces this.
- Use relative links, because the site lives at `https://USERNAME.github.io/REPOSITORY/`.
- All sites under the same `USERNAME.github.io` share browser storage. Prefix the database and cache names with `workout-site-`.
- Calculations (timers, splits, GPX, records) live in `js/core/` and are tested without a browser.

**Hosting.** GitHub Pages, publishing from the `main` branch, `/docs` folder. It is free for public repositories. Cloudflare Pages is the fallback if a private repository is ever wanted. Changing the site's address starts with empty data, so export a backup first.

## 3. Screens

A bottom bar has four tabs: **Today, Workouts, Library, History**. Each tab, store and setting appears with the milestone that builds it. Settings opens from a gear on Today. The bar is hidden while a timer runs.

General rules: light, with navy and orange (section 3.10); text readable at arm's length and timer digits readable from about 3 m; tap targets at least 44 px, and player buttons at least 64 px; respects the notch and home bar.

### 3.1 Today

- Minutes of training this week, with workouts, rows and runs together.
- The workout to start next (last used first) on a large card, two more below it, **New workout**, **Row**, **Import runs**, **Add a run by hand**.
- This week: workouts, rowing time, miles run, by the same weeks as the charts.
- Banners when needed: resume an unfinished session, backup due, site opened outside the Home Screen icon.

### 3.2 Library

- Search by name, and filter by equipment (kettlebell, bodyweight, pull-up bar, band) and level (beginner, intermediate, expert). Filters combine, and the result count is shown.
- Exercise page: name, level, equipment, muscles, instructions, side setting, and your history with it. The level can be changed here in one tap.
- Add, edit and delete. Name and level are required. A duplicate name gives a warning, not a block.
- Deleting hides the exercise. Past history is untouched, and saved workouts that use it keep working and show "deleted from library". Settings has a list to restore from.

### 3.3 Workouts and builder

- List of saved workouts with estimated length and last-done date. Actions: start, edit, duplicate, delete. **Start** and the last-done date come with the player in milestone 5. A deleted workout can be brought back with Undo, or from Settings.
- A workout is a list of blocks. A new workout opens with one circuit block.
- Add movements from the library picker, which allows several at once. Reorder movements and blocks by dragging, with up and down buttons as well.
- For each movement: reps or time, weight, side.
- The estimated length updates as you edit. Where there is no clock, it counts 3 seconds per rep. **[my call]**
- Leaving without saving loses nothing: the changes are kept on the device, marked as not saved, until you save or discard them. They are not in backups. **[my call]**
- **Start without saving** is allowed. The finish screen then offers to save the workout.

```
Swing and pull circuit                    about 24 min
------------------------------------------------------
CIRCUIT                           4:00 on, 1:00 break
  = Two-hand swing         15 reps    50 lb      1:00
  = Pull-up                 6 reps               1:00
  = Goblet squat           12 reps    50 lb      1:00
  = Curl to press          10 reps    2 x 25 lb  1:00
  + Add movement
  Pace: [Slots]  Open      Rounds per set: 1   Sets: 5
------------------------------------------------------
+ Add block                          [Save]  [Start]
```

### 3.4 Player

- A 5-second countdown, then a large timer, the current movement with its target and weight, what comes next, and set and round numbers.
- Buttons: **Pause/Resume**, **Back**, **Skip**, and one large main button whose label depends on the block ("Round done", "Set done", "Finish").
- Work, rest and break have different colors and also different words.
- **Back** goes to the step before, and at the first movement starts it again. Something once finished stays logged as done. **[my call]**
- **Pause** also shows **End workout**, so it can't be tapped by accident. Leaving the player pauses the workout. **[my call]**
- Between blocks the player waits for **Start next block**, then counts down 5 seconds, because the next block may need other weights. **[my call]**
- A hold that is shorter than its slot turns into rest for what is left. In a circuit with reps the site can't know when you finish, so the whole slot counts as work. **[my call]**
- Ending early asks for confirmation, then offers **Save what I did** or **Discard**.
- Finish screen: every target is filled in as done. Correct any reps or weight, add a note, and rate the effort from 1 to 10 if wanted. Saving without changes takes one tap. An amount of 0 means not done. If the site closes before you save, Today offers it again.
- A saved workout opens as an entry that shows the plan and what was done. Today lists the latest three, with **See all**. It can be corrected or deleted, and shows how it compares with the last time (section 5). **[my call]**

### 3.5 Row

- Choose 500 m, 2k, 5k, 30 min, or a custom distance or time.
- Distance pieces count up. The site can't see the rower, so you tap **Stop** when the monitor reaches the distance. Time pieces count down, beep and stop themselves.
- Then enter the distance, plus these optional items: count/min or total strokes, resistance level 1-8, and a note.
- The site shows the split per 500 m, the average stroke rate, and any new best.
- A 5-second countdown comes first, as for a workout. A custom piece of a standard length counts as that standard piece. **[my call]**
- **Pause** stops the clock, but a row paused on the way can't be a best, because the time would be too good. This also applies when iOS closes the site and the row is resumed. Pause also shows **End row**. **[my call]**
- The Row screen also lists the bests and the finished rows, as the History tab does. A saved row can be corrected, or deleted after a question. The time can be corrected for a distance piece, in case **Stop** was tapped late, but not for a timed piece. **[my call]**

### 3.6 Runs

- **Import** opens the iPhone file picker and accepts several GPX files. A results list shows one line per file: imported, duplicate skipped, or an error with its reason. One bad file never stops the others.
- Run page: date, distance, time, pace per mile, best 1 mile, 5K and 10K inside the run, and the route as a line on a plain background with start and end marks. There is no street map, so it works offline and tells no map company where you run.
- **Correct** lets you change distance or time to match the watch. The original numbers are kept.
- **By hand**: date, distance in miles (with 1 mile, 5K and 10K buttons), time, note.
- **Import runs** on Today and on the Runs screen opens the file picker at once. **[my call]**
- The Runs screen lists the bests and the runs week by week, with each week's miles. A run can be deleted, after a question. **[my call]**

### 3.7 History

- One list of workouts, rows and runs, newest first, with a type filter. Entries can be opened, corrected and deleted. Deleting asks first.
- **Records**: rowing 500 m, 2k, 5k and 30 min; running 1 mile, 5K and 10K; each saved workout's best result.
- **Charts**: see section 9.
- **List**, **Records** and **Charts** are three views of the tab. The filter and the choices of the charts are kept when you go back. **[my call]**
- Correcting a workout changes its reps, weights, rounds, finish time, effort and note, never its plan. **[my call]**
- A saved workout's best counts from the last change to its timing or movements, by the rule in section 5. **[my call]**

### 3.8 Settings

Connect or disconnect the widget (section 9c), export backup, import backup, last backup date, sound mode and volume, sound test, screen-on test, rower distance unit, restore deleted exercises and workouts, app version, whether the site is stored for offline use, and **Check for an update**. There is one look, so there is no theme setting.

### 3.9 Ask Claude for a workout

Chosen by the owner on 23 December 2026: free, by copy and paste, with no account, key or request from the site. It is built after the workout builder. The details below are **[my call]**.

- **Ask Claude for a workout**, on the Workouts tab, opens a screen with three steps: copy, ask, paste.
- **Copy request** copies a text with the owner's equipment, usual kind of workout, the exercises in the library with their levels, and the form the answer must have. The screen says what is copied and can show the whole text.
- The owner pastes it into the Claude app, adds what they want, such as "25 minutes, mostly pulling", and copies the answer.
- **Paste workout** reads the answer, also when other words surround the workout. It opens in the builder, unsaved, to check, edit and save. If another new workout isn't saved yet, the site asks before replacing it.
- If the iPhone refuses the paste, the owner can paste into the box by hand and tap **Use this text**.
- The answer uses the block format in section 10, with exercise names in place of ids. It gets the same checks as a backup, and its text is shown as text.
- An exercise that isn't in the library is named, and the owner picks another, with similar names first, or adds it.
- If the answer can't be read, the site says so, changes nothing and keeps the pasted text while the site is open. If only one part is wrong, it names the block and movement.

### 3.10 Look

Version 1.1.0 replaced the first look (charcoal with amber, 23 December 2026). On 24 December 2026 the owner found that too dark, asked for navy and orange with some white and more casual lettering, and sent a picture of a fitness app whose style they like. From it come the light background, large round cards, large light numbers, white pills and the floating tab bar, but not its colors, photos or drawings. The look covers every screen. The details below are **[my call]**. The values are variables at the top of `docs/css/app.css`.

- **Color.** Light blue background that fades toward white, with white cards. Orange marks the main action and the picture of the current tab. Links are blue, because orange words are hard to read on white. A chosen option and the current tab are navy. Red text means delete or a problem. Color never carries meaning without a word beside it.
- **Buttons** are pills. One filled orange button per card. Others are white on the page and light blue on a card. Small actions in a list are plain words.
- **Lettering.** Everything uses the iPhone's own rounded lettering (`ui-rounded`). Titles and results are large and light. It is on the phone, so no font file is needed. Computers without it show their usual lettering. Digits have equal widths, so a running clock doesn't jump.
- **Shape.** Corners of 24 px on cards, a faint shadow under them, and thin lines between rows.
- **Tab bar.** It floats above the page. The current tab shows its picture and word on navy, the others only their word.
- **Today** opens with this week's minutes of training in large digits, then the workout to start next on a navy and blue card with a kettlebell.
- **Icons** are the site's own line drawings in `docs/js/icons.js`. An icon without a word has a label for screen readers.
- **Home Screen icon.** An orange cartoon kettlebell with a thick navy outline, on one flat blue. No shading, at the owner's request.
- **Movement** is short and only shows what changed. It is off when the iPhone's Reduce Motion is on.

**Player and rowing timer.** The whole screen takes the color of the phase, and the phase is also named in words. The clock fills the width, with the movement, target and what comes next below it. Pause is the large middle button, with Back and Skip beside it.

| Phase | Background | Text |
|---|---|---|
| Work, rowing | Orange `#ff9326` | Navy `#14294d` |
| Rest inside a set | Green `#0c7560` | White |
| Break between sets | Blue `#1f68c1` | White |
| Countdown, paused | Navy `#16315f` | White |

**Runs, history and charts.** Results are large and light, with a small gray label. Charts sit on a card with thin gray lines. Workouts are orange `#d96a00`, rowing blue `#2566c8` and running green `#14936c`, each named in words as well.

## 4. Starting library

Source: `github.com/yuhonas/free-exercise-db`, whose exercise data is public domain (The Unlicense). Its images are not covered by that and are not used. Checked on 23 December 2026: it has 56 kettlebell exercises, 41 of them rated intermediate, and 112 bodyweight exercises other than stretches, 89 of them rated beginner. Its ratings therefore need correcting.

`tools/build-library` turns the source data and the list below into one file of 90 movements. An asterisk marks movements that need original instructions. Where the source has the exercise under another name, reuse its text. Four more movements have original text, because the source describes a different version: Two-Arm Kettlebell Military Press, Hanging Knee Raise, Wide-Grip Pull-Up and Muscle-Up.

**Kettlebell**

- Beginner: Goblet Squat, Two-Hand Swing*, Kettlebell Deadlift*, Kettlebell Romanian Deadlift*, Kettlebell Halo, Alternating Floor Press, One-Arm Kettlebell Floor Press, One-Arm Kettlebell Row, Two-Arm Kettlebell Row, Kettlebell Curl*, Kettlebell Overhead Triceps Extension, Suitcase Carry*, Farmer's Carry*, Goblet Reverse Lunge*
- Intermediate: One-Arm Kettlebell Swing, Kettlebell Curl to Press*, One-Arm Kettlebell Press*, Two-Arm Kettlebell Military Press, Alternating Kettlebell Press, Kettlebell Seated Press, Kettlebell Seesaw Press, Kettlebell Arnold Press, One-Arm Kettlebell Push Press, Double Kettlebell Push Press, One-Arm Kettlebell Clean, Two-Arm Kettlebell Clean, Clean and Press*, Kettlebell Thruster, Front Squat with Two Kettlebells, Kettlebell Sumo High Pull, Kettlebell One-Legged Deadlift, Gorilla Row*, Kettlebell Figure 8, Lunge Pass Through, Kettlebell Windmill, Double Kettlebell Swing*
- Expert: Turkish Get-Up, One-Arm Kettlebell Snatch, Double Kettlebell Snatch, One-Arm Kettlebell Clean and Jerk, Double Kettlebell Jerk, Bent Press, Kettlebell Pistol Squat, One-Arm Overhead Kettlebell Squat, Alternating Renegade Row, Bottoms-Up Clean

**Bodyweight and pull-up bar**

- Beginner: Bodyweight Squat, Reverse Lunge*, Walking Lunge, Push-Up, Knee Push-Up*, Plank, Side Plank, Dead Bug, Glute Bridge, Single-Leg Glute Bridge, Mountain Climber, Jumping Jack, High Knees, Bear Crawl*, Superman, Dead Hang*, Scapular Pull-Up
- Intermediate: Pull-Up, Chin-Up, Negative Pull-Up*, Close-Grip Push-Up, Wide Push-Up, Pike Push-Up*, Plyo Push-Up, Burpee, Jump Squat, Split Jump, Hollow Hold*, Hanging Knee Raise, V-Up, Russian Twist
- Expert: Wide-Grip Pull-Up, Muscle-Up, Single-Arm Push-Up, Handstand Push-Up, Pistol Squat*, Hanging Leg Raise, L-Sit Hang*

**Band** (a few, because the owner has bands)

- Beginner: Band-Assisted Pull-Up, Band Pull-Apart, Band Row*, Band Good Morning, Band Shoulder Press, Band Squat

Main rating changes from the source: pull-up, chin-up and plyo push-up go from beginner to intermediate. Turkish get-up, clean and jerk, double jerk, bottoms-up clean, wide-grip pull-up, muscle-up and single-arm push-up go from intermediate to expert.

**Updates to the starting library** never overwrite an exercise the owner has edited or deleted. Starting exercises have the same `id` on every device, so a backup merges into a new phone without doubles.

## 5. Blocks and logging

| Block | Settings | How it runs | What is logged |
|---|---|---|---|
| **Circuit, slots** (default) | Movements, slot length (default 1:00, can differ per movement), rounds per set, sets, break | Each movement has its slot: do the reps, rest until the slot ends, then the next one starts by itself | Reps and weight per movement and set |
| **Circuit, open** | Movements, time on, sets, break | Go round the movements until time is up. Tap **Round done** each time | Full rounds, plus leftover reps |
| **Reps** | One movement, sets, reps, weight, rest between sets | Tap **Set done**. Rest counts down and the next set waits for you | Reps and weight per set |
| **Timed** | One movement, work, rest, rounds | Work and rest alternate by themselves | Intervals finished. Reps optional |
| **For time** | Movements, reps, rounds | The clock counts up until **Finish** | Total time, and time per round |

**Circuit arithmetic.** In a slots circuit, time on = the sum of the slots x rounds per set. Four movements at 1:00 for one round is 4:00 on, and so is four movements at 0:30 for two rounds. The builder shows this as you edit. There is no break after the last set. Five sets of 4:00 with 1:00 breaks take 24:00.

**Slots need no tapping.** Movements count as done at their targets. If you fall short, correct it on the finish screen. A movement you skip is logged as not done.

**Weight** is none, one or two kettlebells at a weight in pounds, or a band by color or name.

**Side** is one of: both together, each side (12 means 12 left and 12 right), or alternating (12 means 12 in total). In a timed block, "each side" beeps at half time to switch.

**Comparing** uses the last time you did the same saved workout. If its timing or movements have changed since, the site says so and does not claim a record. A different weight doesn't count as a change, and neither do other target reps where the reps are the result. **[my call]**

**The result of a workout [my call]** is one number, by its blocks: the finish time if every block is for time, the full rounds if every block is an open circuit or timed, otherwise the total reps, or the seconds held if nothing has reps. Reps for each side count twice. A workout for time that wasn't finished has no result.

## 6. Timers, sound and screen

**Time comes from timestamps.** A session stores its plan and a list of events with their times: start, pause, resume, skip, back, round done, set done, finish. The current state is always worked out from the plan, the events and the current time. Screen refreshes only redraw it.

- After the phone locks or you switch apps, the timer is right on return. The site says how long it was hidden.
- Events are saved as they happen. If iOS closes the site, Today offers **Resume** (paused at the last event or screen refresh, saved at least every 5 seconds), **Save what I did** or **Discard**.
- Only one session can be active.

**Keeping the screen on.** Ask for the wake lock when Start is tapped, ask again whenever the site becomes visible, and release it on finish. If it is missing, refused or lost, show a banner for as long as that lasts:

> Your screen may turn off. In iPhone Settings, open Display & Brightness, then Auto-Lock, and choose Never. Change it back after your workout.

**Sound.** Beeps for the last 3 seconds of each phase, and a different tone when work, rest or the workout begins or ends. The Start tap unlocks sound. The volume is low, medium or high. Every cue also has a visible change.

- **Beep along with music** (default) uses the browser's `ambient` audio type. Music from other apps keeps playing, but silent mode mutes the beeps, so the opening countdown says to keep the iPhone out of silent mode.
- **Beep in silent mode** uses `playback`, which turns off the music of other apps. It is in Settings, away from the player, asks before it changes, and Settings says what it does while it is on. A site can't choose both: Safari has no type that ignores silent mode and mixes with music.
- **Findings on the owner's iPhone.** With `playback`, starting a workout stopped Spotify. Version 1.0.1 switched the sound on as `ambient` and changed it to `playback` once it ran, and the music still stopped. An early test in milestone 2 had suggested that `playback` leaves music on; that was wrong. With `ambient` and the ringer on, the owner confirmed that beeps and music work together, also after switching apps. Version 1.1.1 therefore made `ambient` the default, also for data saved before.
- **While another app is on the screen** the site can't beep: `ambient` sound stops there, and only `playback` may go on. The timer stays right.
- **Back from another app**, the sound can stay off, or say that it runs while its clock stands still. The player checks every second and starts it again by itself. If that fails, it asks for a tap.
- **Open question:** the phone's voice may be heard over music in silent mode, because Safari plays it apart from other sound. **Voice over music** on the tests page finds out.
- Hand each beep to the sound clock a little early with its exact delay.
- iPhones don't play website sounds reliably once the screen is off, so the site makes no promise of that.

## 7. Rowing rules

- Split = time in seconds / (distance in meters / 500). Example: 2,000 m in 8:00 is 2:00.0 per 500 m.
- Stroke rate is the entered count/min. If total strokes are entered instead, it is strokes / minutes. Strokes for this row are the monitor's **count**, not **total count**, which I take to be the machine's running total.
- Distance is optional. Without it the row is saved with its time and a note that it can't have a split or a best.
- 500 m, 2k and 5k bests: the fastest piece of that type with a distance from the target up to 2% over. The recorded time is used unchanged.
- 30 min best: the longest distance in a completed 30-minute piece.
- Bests show the resistance level used. Distances from a magnetic home rower can't be compared with other machines, only with this one.
- **Unit.** The monitor names no unit, and the owner thinks it is meters, so the form starts with meters. It also takes km or miles and remembers the choice. Settings can change it.
- A monitor in km or miles shows two decimals, so it can't show every target exactly. The target rounded that way, such as 0.31 mi for 500 m, counts as the target. **[my call]**

## 8. Run rules

### Getting a run into the site

1. Record the run with the Workout app on the watch.
2. On the iPhone, export it as GPX with **WorkoutGPX**. Its App Store page lists it as free, with no data collected, and able to export several runs at once. Save the files to the Files app.
3. In the site, tap **Import runs** and choose the files.

A website can't appear as a target in the iPhone's share sheet, so the Files step is needed. If the app disappears, the Health app's **Export All Health Data** makes a zip file that includes routes as GPX. Other free exporters also exist.

### Reading GPX

- Don't restrict the file picker by type, because iOS may grey out GPX files. Check the contents instead.
- Read track points with latitude, longitude, time and, if present, elevation. Work with any track or segment count, with or without XML namespaces.
- **Bad points** are dropped and counted: missing or impossible coordinates, missing time, time not later than the previous good point, or a jump that implies more than 10 m/s.
- **Totals from the file come first.** WorkoutGPX writes Apple's own totals in the description, such as "Distance 1.47 mi, Duration 19m 38s". Use them, so the site matches the Fitness app. Ignore a distance more than 20% away from the GPS distance, and a time more than 60 seconds over the elapsed time. The two totals are checked separately. Keep the GPS numbers as well.
- **GPS distance** is the sum of great-circle distances between good points, never across a segment break. It is used when the file has no usable total. On two real runs it was 3% over and 6% under Apple's.
- **Elapsed time** is last point minus first. **Run time** removes pauses: segment breaks, and gaps over 10 seconds in which the average speed was under 0.5 m/s. The site shows run time and uses it for pace, unless the file gives Apple's duration.
- A file needs at least 2 good points and 50 m, or it is refused.

### Duplicates

- Skip a file if a run already exists that starts within 5 seconds and whose distance is within 5%. This also applies within one batch.
- If a hand-entered run has the same date and a distance within 5%, ask whether to replace it or keep both. Until that is answered both are kept, so nothing is lost. Replacing moves the note to the imported run. **[my call]**

### Records

- An imported run gives the fastest continuous 1 mile (1,609.344 m), 5K (5,000 m) and 10K (10,000 m) found anywhere inside it. Interpolate between points so the length is exact. Use elapsed time for this, so a pause can't create a false record.
- If the run's distance comes from Apple's total, scale the GPS distances to match it before looking for these.
- If distance or time has been corrected, scale these results to match and mark them "corrected".
- Apple's total has two decimals, so 10K reads 6.21 mi, which is 6 m short. A total that is short by no more than that rounding (0.005 mi) counts as the whole distance. For the same reason, 3.11 and 6.21 typed as miles are taken as 5K and 10K. **[my call]**
- A typed run faster than 10 m/s is refused as a mistake. **[my call]**
- A hand-entered run counts only if its distance is from 0.5% under to 2% over the record distance. Its total time is used unchanged.
- Weekly mileage runs Monday to Sunday, by local date at the time of the run. A GPX file doesn't name its time zone, so an imported run gets the phone's time zone at import. **[my call]**
- Records are always recalculated from the runs, so deleting or correcting a run fixes them.

## 9. Charts

Drawn as SVG by the site itself. One range control stays in reach above all of them: 3 months, 1 year, all. **[my call]**

| Chart | Shows |
|---|---|
| Training per week | Minutes, split into workouts, rowing and running |
| Saved workout | Result each time: rounds, total reps or finish time |
| Exercise | Heaviest weight and total reps per week |
| Rowing | Split over time for the chosen piece; distance for 30 min |
| Running | Miles per week, and pace per run |

Faster is always drawn higher for splits, paces and finish times, and the axis says so. With one result, show the number instead of a chart. Tapping a point shows its date and value.

Details, all **[my call]**:

- Weeks run from Monday to Sunday, by the date where the entry was done. A range starts with a whole week, and weeks without training are shown empty.
- Every chart has **Show the numbers**, a table of what is drawn.
- Two bells are added up for the heaviest weight, so 2 x 25 lb is 50 lb. An exercise with a time target gets a chart of its time per week.
- The rowing chart leaves out rows that can't be a best, such as a paused one, and says how many. The chart of a saved workout does the same with results from before a change.

## 9b. Offline use and updates

- `docs/sw.js` keeps every file of one version on the phone. After one load online, the site opens and does everything without a connection.
- It holds a checksum of every file. If the server still sends an old copy of one, just after a release, nothing is installed and the site tries again later, so two versions never mix.
- The site looks for a new version each time it is opened or shown again. The new one waits, stored, until **Update now** is tapped or the site is closed and opened.
- The part that updates the site (`js/offline.js`) loads apart from the rest, so a version that doesn't start can still be replaced.
- Saved data is not part of this. An update never touches it, except for a tested upgrade step.

## 9c. The owner's widget

Chosen by the owner on 27 December 2026: every workout finished on the site, whatever its type, shows on their iPhone widget, which starts empty each Monday. The widget is made in the Claude app and isn't in this repository. The details below are **[my call]**.

- A widget can't read the site's storage, so the site writes a message to one document in the owner's own free Firebase project, and the widget reads it there. The owner chose this on 27 December 2026, because version 1.2.0 used `ntfy.sh`, which had just begun to refuse messages from websites.
- The **widget code** is `project/name`: the project's ID and the name of the document. Whoever knows it can read and write that document, so the name is long and random, and never in this repository. The owner pastes the code once in Settings. The project's rules allow that one document, with one text of under 4,000 letters, and nothing else. No password or key is involved.
- The document stays until the next message replaces it. **Disconnect** deletes it.
- **What is sent:** the kind (`kettlebell`, `bodyweight`, `row`, `run`) and the date of each entry of this week and last week, the number of entries in each of the last 54 weeks, and when the data last changed. No names, reps, times, distances, notes or routes. A workout is `kettlebell` if any of its movements uses one. Settings says all this.
- **Everything in History counts**, also a workout that was ended early and saved. Correcting, deleting and importing are followed.
- **When:** after each saved change, and when the site is opened, shown again or back online, if something is new or the last message is over 3 hours old. Each message holds everything, so a lost one is made good by the next. A failure never stops or delays saving.
- **Two copies of the site:** the widget keeps the message whose data changed last, so an old backup opened on the laptop doesn't win. A change made in that copy would, so disconnect the widget there.
- A copy with no saved data, such as the site in Safari, sends nothing.
- The widget looks about every 30 minutes, when iOS lets it, or at once with its refresh button.

```json
{ "v": 1, "at": "2026-12-27T18:00:00.000Z", "weeks": { "2026-12-21": 3 }, "days": [["2026-12-22", "kettlebell"], ["2026-12-27", "run"]] }
```

`weeks` is keyed by its Monday. It is stored as text in the field `message`. Changing this format means changing the widget as well.

## 10. Data model

Stored in IndexedDB as plain records. Every record has `id` (UUID), `createdAt` and `updatedAt` (UTC, ISO 8601). Distances are in meters and durations in seconds. Weights keep their unit. Miles and paces are worked out for display only.

| Store | Main fields |
|---|---|
| `exercises` | `name`, `level`, `equipment[]`, `muscles[]`, `instructions[]`, `side`, `source` (`starter` or `mine`), `starterId`, `editedByMe`, `deletedAt` |
| `workouts` | `name`, `note`, `blocks[]`, `deletedAt` |
| `sessions` | `workoutId`, `workoutName`, `startedAt`, `timeZone`, `durationSec` (without pauses and the opening countdown), `status` (`complete` or `partial`), `plan` (full copy), `events[]`, `results[]`, `effort`, `note` |
| `rows` | `startedAt`, `timeZone`, `pieceType`, `targetMeters` or `targetSec`, `durationSec` (without pauses and the countdown), `pausedSec`, `distanceMeters`, `strokes`, `strokeRate`, `resistance`, `note` |
| `runs` | `startedAt`, `timeZone`, `source` (`gpx` or `manual`), `distanceMeters`, `runSec`, `elapsedSec`, `gps` (distance and run time from GPS points alone), `original` (numbers before correction, or null), `bests` (fastest seconds for `mile`, `5k` and `10k` inside the run, or null; worked out again from the route when the run is corrected), `droppedPoints`, `note`. A hand-entered run has no `gps` or `elapsedSec`, and starts at noon because only its day is known |
| `routes` | `runId` (also its `id`), `segments[]`, each a list of `[secondsFromStart, latitude, longitude, elevation]` |
| `settings` | One record: `sound` (`mode` and `volume`), `rowUnit` (`m`, `km`, `mi`, or null until it is chosen), `widgetCode` (or null), and `firstChangeAt`, `lastChangeAt` and `lastBackupAt` for the backup reminder |
| `active` | The unfinished session or row, if any. Not exported |

A block:

```json
{
  "id": "b1",
  "type": "circuit",
  "pace": "slots",
  "sets": 5,
  "breakSec": 60,
  "roundsPerSet": 1,
  "items": [
    {
      "exerciseId": "…",
      "exerciseName": "Two-Hand Swing",
      "target": { "kind": "reps", "reps": 15 },
      "load": { "kind": "kettlebell", "count": 1, "value": 50, "unit": "lb" },
      "side": "both",
      "slotSec": 60
    }
  ]
}
```

A session's `results[]` has one entry per block, in the order of the plan:

| Block | Result |
|---|---|
| Circuit with slots, reps | `entries[]`: `itemIndex`, `set`, `round`, `reps` or `sec` (0 is not done), `load` |
| Open circuit | `sets[]` with `rounds` and `extraReps`, and `loads[]` |
| Timed | `intervals`, `reps` (or null), `loads[]` |
| For time | `finished`, `totalSec`, `roundSecs[]`, `loads[]` |

Other loads are `{ "kind": "none" }` and `{ "kind": "band", "label": "green" }`. The other block types are `reps`, `timed` and `forTime`.

**History never changes by accident.** A session keeps its own copy of the plan, with each exercise's name, level and equipment as they were that day. History screens read that copy, never the live library.

**Format changes.** The data has a `schemaVersion`. Each upgrade step has a test that loads data from the previous version. Backups from older versions import. A backup from a newer version is refused with a message to update the site.

### Backup

- **Export** makes one file, `workout-backup-YYYY-MM-DD.json`, holding every store except `active`, plus `format`, `schemaVersion` and `exportedAt`. On the iPhone it opens the share sheet, where the owner picks **Save to Files**, then iCloud Drive. On a computer it downloads.
- The file includes run routes, so it can reveal where the owner lives. The export screen says so.
- **Import** checks the whole file first, then shows what it contains and offers:
  - **Merge**: add what is missing, and where both have a record keep the newer one. Records permanently deleted since the backup come back. A starting exercise the owner changed or deleted always beats one nobody touched. This device keeps its own settings.
  - **Replace everything**: offers an export first, then asks for confirmation.
- Either all of an import succeeds or nothing changes.
- **Reminder**: shown on Today if something has changed since the last backup and that backup is over 7 days old, or there has never been one and 7 days have passed since the first saved change.
- Ask the browser for persistent storage, and show in Settings whether it was granted.

**Safari and the Home Screen icon keep separate data.** When the site is opened in Safari on the iPhone, it says so and explains how to add or open the icon. Removing the icon can delete the data.

**A new icon picture** doesn't reach an icon that is already on the Home Screen. Each added icon has its own data. So: export a backup in the old one, add the site again, import the backup there, check it, and only then remove the old one. Raise the name of the file in `docs/icons/` when the picture changes, because Safari can keep an old one. The drawing is `tools/icon.svg`.

## 11. Empty and error states

| Situation | What the owner sees |
|---|---|
| No saved workouts | "No workouts yet." and **Build your first workout** |
| No search results | "Nothing matches." with **Clear filters** and **Add "…" as my own** |
| No history | "Finish a workout, row or run and it will show up here." |
| No record yet | A dash, and what would set it: "Row 2,000 m to set this." |
| Empty block | Start is disabled, with "Add at least one movement". It can still be saved |
| Copied answer can't be read | "There is no workout in this text. Copy Claude's whole answer and paste it again." |
| Copied answer has a wrong part | "The site can't use one part of this workout: block 2, Pull-Up. Tell Claude about it, then copy the new answer and paste it here." |
| The request is pasted back | "This is the request, not Claude's answer. Copy the answer in the Claude app and paste it here." |
| Not a GPX file | "*name* isn't a GPX file. Export the run as GPX and try again." |
| Damaged GPX | "*name* is damaged and can't be read. Export it again." |
| GPX with no times | "*name* has a route but no times, so it may be a planned route, not a run." |
| Too few good points | "*name* has too little GPS data. You can add this run by hand." |
| Some points dropped | Imported, with "Ignored 12 bad GPS points" |
| Duplicate | "Already imported: 5.02 mi on Dec 20" |
| Impossible entry | A message beside the field, such as "Time must be more than zero" |
| Backup can't be read | "This isn't a workout backup, or it is damaged. Nothing was changed." |
| Wrong widget code | "This isn't a widget code. Copy the whole code and paste it here." |
| Widget message not sent | "It couldn't be sent. Check your connection. The site tries again the next time you open it." |
| Storage full or failed | "This wasn't saved." The entry stays on screen, with **Try again** and **Export backup** |
| Screen may turn off | The banner in section 6 |
| New version ready | "Update ready" with **Update now**. Never shown or applied during a session. Closing and opening the site also brings the new version |

## 12. Milestones

Each one is published and checked on the owner's iPhone before the next starts. A milestone passes only if every line passes.

### 1. Blank site online and on the Home Screen

- [x] The `https://` address opens on the iPhone and shows the site name and version.
- [x] The Home Screen icon has its own picture and opens without Safari's address bar.
- [x] After a small text change is published, the icon shows it when reopened, within 15 minutes.

### 2. Two risky things proved on the real phone

Nothing is saved in this milestone.

- [x] One real GPX file from the watch, chosen on the iPhone, shows its time and distance. Compared with the Fitness app, time is within 10 seconds and distance within 3%.
- [x] A photo or other non-GPX file shows a clear error.
- [x] With Auto-Lock at 30 seconds, the screen stays on through a 3-minute test timer opened from the Home Screen icon.
- [x] When the wake lock is refused (forced with a test switch), the warning appears.
- [x] After locking the phone for 1 minute during the timer, it is within 1 second of a separate stopwatch.
- [x] Beeps are tried with music playing and with silent mode on, in both sound modes. The results are written into section 6. Any result passes, because this is a finding.

### 3. Exercise library and backup

- [x] The library has 60-100 movements, no stretches and no images, and includes the two-hand swing. Pull-up is not beginner.
- [x] Searching "swing", then filtering to kettlebell and beginner, shows Two-Hand Swing and not One-Arm Kettlebell Swing.
- [x] A changed level and an added exercise are still there after closing and reopening the site.
- [x] Export to iCloud Drive, delete the added exercise, import with **Replace everything**: it is back.
- [x] Importing a damaged file changes nothing and shows the error.

### 4. Workout builder

- [x] The example circuit in section 3.3 can be built in under 3 minutes and shows 24 min.
- [x] Each block type can be added, edited, reordered and removed.
- [x] A saved workout can be reopened, changed and duplicated. Changing the copy leaves the original alone.
- [x] Backup and restore include workouts.

### 4b. Ask Claude for a workout

- [x] The copied request, pasted into the Claude app with a wish, gives an answer the site can read.
- [x] That answer opens in the builder with the right movements, times and weights, and can be saved.
- [x] An answer with an exercise that isn't in the library names it and offers a way on.
- [x] Pasting other text, or half an answer, shows the error and changes nothing.

### 5. Player and logging

- [x] A shortened circuit of 3 movements, 20-second slots, 2 sets and a 15-second break runs hands-free and ends at 2:15, within 1 second, not counting the opening countdown.
- [x] Pause for 30 seconds, skip one movement and go back once: the timer and the log are both right.
- [x] Each block type can be played and logged.
- [x] Force-closing the site during a workout and reopening it offers Resume.
- [x] After renaming, then deleting, an exercise used in a logged workout, that history entry is unchanged.

### 6. Rowing

After being sent these checks, the owner said that it looks good, without naming each one. The first stays open until the monitor's unit is known.

- [ ] A real piece can be timed and saved, and the monitor's distance unit is confirmed. (24 December 2026: the monitor names no unit, and the owner thinks it is meters.)
- [x] 2,000 m in 8:00 shows 2:00.0 per 500 m. 240 strokes in 8:00 shows 30 per minute.
- [x] A faster 500 m replaces the best. A slower one doesn't. A 480 m piece doesn't count.
- [x] A row without a distance is saved, and no split or best is shown.

### 7. Runs

After being sent these checks, the owner said that it looks good, without naming each one.

- [x] Choosing three files at once (one new, one already imported, one damaged) gives three correct result lines and adds one run.
- [x] The route has the same shape as in the Fitness app.
- [x] A hand-entered 5K in 25:00 shows 8:03 per mile and appears in the 5K record if it is the fastest.
- [x] A made-up test file with a known fastest mile in the middle gives that mile to within 1 second.
- [x] Weekly mileage equals the sum of that week's runs.
- [x] Backup and restore include routes.

### 8. History, charts and offline use

After being sent these checks, the owner said that it looks good, without naming each one. "Update ready" stays open until the first update after 1.0.0 has been installed with it.

- [x] Workouts, rows and runs appear in one list. The filter, correction and deletion work, and records follow.
- [x] Each chart in section 9 matches its entries when checked by hand on three points.
- [x] After one online load, in airplane mode with the site force-closed, it opens, plays and logs a workout, and imports a GPX file from the iPhone.
- [ ] A new version installs through "Update ready" and keeps all data.
- [x] A backup restores fully on the laptop's browser.

### 9. Widget

- [ ] After pasting the widget code and tapping **Connect**, Settings shows "Last sent", and the widget shows this week's workouts after a refresh.
- [ ] A workout, row or run saved on the site appears on the widget.
- [ ] On Monday the widget starts empty, and the month and year still count the week before.

## 13. Owner's steps for milestone 1

Claude does everything else. Button names can change, and Claude will correct these steps if a screen looks different.

**A. Create the repository (once, on the laptop)**

1. Go to `github.com` and sign in.
2. Click the **+** at the top right, then **New repository**.
3. Under **Repository name**, type a short name such as `workout`. It will be part of the site's address, so avoid personal details.
4. Choose **Public**.
5. Turn on **Add a README file**.
6. Click **Create repository**.
7. Send Claude the repository's address. If Claude can't open it, Claude will send a link to grant access.

**B. Turn on the website (once, after Claude says the first files are in)**

1. Open the repository and click **Settings** in its top row.
2. In the left column, click **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Under **Branch**, choose **main**, then **/docs**, then click **Save**.
5. Wait about two minutes and refresh the page. The site's address appears at the top.

**C. Add it to the iPhone**

1. Open the address in **Safari**.
2. Tap the **Share** button (a square with an arrow pointing up). If you don't see it, tap the **•••** button first.
3. Scroll down and tap **Add to Home Screen**.
4. If there is an **Open as Web App** switch, leave it on.
5. Tap **Add**. From now on, always open the site from this icon.

## 14. Still to find out

| Question | Settled in | Until then |
|---|---|---|
| What does the GPX exporter do with pauses? Its files read correctly, but neither test run had one | The first run with a pause | Rules in section 8 |
| What unit does the rower use for distance? The monitor names none. The owner thinks it is meters | The next real row: about 200 after one minute means meters | Meters, unless another is chosen |
