# Editing Chai for friends

Open 12-final-videos/FirstStore.mp4 for the captioned film. FirstStore-clean.mp4 has the same narration, graphics and music with the subtitles switched off. FirstStore.srt and FirstStore.vtt match the 102-second programmes. The promo has its own burned captions and FirstStore-30s sidecars.

## Render

Use a copy of the package for edits. The build commands replace the corresponding exports. The reference workstation uses Windows x64, Node 22.17, Segoe UI and Georgia. Font files are supplied by Windows. Run the following in 11-editable-project after extracting all 12 folders together.

```powershell
npm install
npm run prepareMedia
npm run main
npm run clean
npm run portrait
npm run uhd
npm run promo
npm run check
```

To change just the portrait edit, prepare the media and run npm run portrait. The promo and storyboard both use the finished captioned master. Media preparation decodes the opening and phone clips to the local .frames cache. Use a fresh cache after replacing recordings. The full project renders from local files after installing dependencies. It needs no credentials or connected device.

## Timeline

- 02-script/narration.json holds caption start, end and text in seconds. audio.cjs places the six English takes, adjusts levels, adds the music and effects, and exports the voice track, mix, script and sidecars. Replace a take with new speech when changing spoken words. Changing the captions alone leaves the audio unchanged.
- 04-brand-assets contains vector artwork and the original motion opener. 05-character-assets/cast.cjs draws the cast and reusable props. 07-motion-graphics/scenes.cjs animates the kitchen, store, street and handoffs.
- 06-mobile-recordings contains Android emulator video and stills. These are the editable media originals. See 01-research/verification.md for the use of test data. 07-motion-graphics/edits.json contains rows of [start, end, media name, source offset, speed]. All times use seconds. Three entries indicate a held PNG. Longer rows refer to a recorded MP4. The clips are sampled at 15 fps and the composition runs at 30 fps. The cursor rings, zooms, stage labels and overview of order stages are graphics.
- render.cjs controls the animation, phone mask, titles, camera, time cuts, touch positions and captions. The portrait layout has its own framing and type settings. short.cjs selects the 900-frame cut. storyboard.cjs extracts the fifteen story panels.
- Use `node render.cjs proof 10 15 24 34 56 70 81 99` or change proof to vertical-proof. In a standalone extraction the proof images go in .proofs. inspect.cjs makes contact sheets for the Android takes. captions.cjs checks the full-length cue times against the speech waveform. verify.cjs probes and decodes the videos, checks the caption text, measures audio levels and makes review sheets.
- The export canvas is native to each output size. The existing 1080p opener and the recorded mobile pixels have fixed source resolutions. The UHD edition redraws the characters, shapes, text and layouts at double the landscape dimensions.

