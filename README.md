# Music Hero

A local browser-based practice tool for four-string bass. No scoring, listening, accounts, or uploads.

## Use

Once GitHub Pages is enabled, open the hosted app at https://zymsys.github.io/music-hero/. No development server is needed. Imported files and saved practice settings remain in browser storage; they are not uploaded to GitHub. Browser storage is origin-specific, so a library imported at localhost is separate from the hosted one.

## Run

Requires Node.js 24 (Node 20.19+ or 22.12+ also supported by Vite).

```sh
nvm use 24
npm install
npm run dev
```

Open http://127.0.0.1:5173/ in your browser. If the dependency install already completed, skip it. Keep using this same browser profile and address to retain the local library.

Click **Import score** (or drop a file on the app). Import Guitar Pro GP, GP3/4/5, GPX or supported MusicXML files that contain four-string tablature. Select a practice track. The four lanes run from low to high string, and fret numbers fall toward the NOW line. Click Play.

- Restart, navigate bars, scrub, select speed (25–150% in 5% steps), and change look-ahead.
- Optional one-bar count-in (following the starting measure’s meter), metronome, and reference notes. Reference notes are muted by default.
- Other tracks can be enabled/muted; initial guide playback uses simple synthesized tones rather than full instrument samples.
- Mark a practice range with `[` (in) and `]` (out). The out measure is inclusive. Marking out parks at the start; play once or enable Repeat range. Restart/Home replays from the in point with optional count-in. Clear/Escape restores the full song. Ranges use expanded playback occurrences (repeats are included) and are remembered per track.
- Imported files are saved in IndexedDB; speed and practice options are saved independently for each score/track in localStorage. Imports with matching file content are deduplicated. Removing an entry removes its stored file; source file on disk is unchanged.
- Space plays/pauses; Home restarts; left and right arrows navigate bars when focus is not on a control.

## Deployment

In Settings → Pages, select GitHub Actions as the build source. The included deployment workflow runs tests and builds the static site on pushes to `main` or on manual dispatch.

## Development

```sh
npm test
npm run build
```

The automated tests generate original basic exercises, including a native Guitar Pro round trip. They verify timing, four-string mapping, ties/rests, and repeated bars. Your own score is never read by the development tools.

## Scope and limitations

AlphaTab's importer and generated playback timeline provide score timing. The first version visualizes standard string/fret notation; it does not explicitly display bends, slides, hammer-ons, grace-note effects or other playing techniques. The simple Web Audio guide renders MIDI note pitches/durations, not soundfonts, drum timbres or pitch-bend information. Alternate fingering editing and dedicated drum/guitar renderers are later milestones.

The browser's site storage can be cleared or evicted; retain your original Guitar Pro files.
