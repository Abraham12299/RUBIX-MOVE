# RUBIX MOVE

Eight body-controlled games: Snowboard, Boxing, Tennis, Morning Run, Goalkeeper, Skipping Rope, Dance and Fruit Slash. Every game has its own warm-up and cool-down.

Keep every folder exactly as it is. The camera only works from an https link (GitHub Pages is fine) or in the Android app, not by double-clicking `index.html`.

- `RUBIX-MOVE.apk`: the Android app. The main page has a button that downloads it.
- `android/`: source of the app. `android/build.sh` builds it from the files in `site/`. The signing key is private and must never be put in this repository.

## Files you may want to change
- One file per game: `js/snow.js`, `js/box.js`, `js/tennis.js`, `js/run.js`, `js/goal.js`, `js/rope.js`, `js/dance.js`, `js/fruit.js`
- `js/stretch.js`: warm-up and cool-down moves for each sport
- `js/punch.js`: how punches are read. `js/tracker.js`: every other body movement
- `js/ghost.js`: saving and sending ghosts
- `js/engine.js`, `STYLES`: the music patterns
- `index.html`: main page, words and colours

## Ideas for later
- Intense Pro sessions with water breaks
- Players adding their own music
- Accounts, and playing with friends online by sharing a code

## Credits
- three.js (MIT), MediaPipe Pose by Google (Apache 2.0)
- Characters "Michelle" and "X Bot" from Adobe Mixamo, via the three.js examples
- Barlow font (SIL Open Font License, see `fonts/OFL.txt`). Music and sounds are made in code for this game.
