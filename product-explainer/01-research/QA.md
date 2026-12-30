# FirstStore · Chai for friends

## Delivery review

| Deliverable | Status | Evidence |
| --- | --- | --- |
| 01 Research | COMPLETE | Product evidence, implementation boundaries and source inventory in this folder |
| 02 Final script | COMPLETE | Timed English script and 24 narration cues |
| 03 Storyboard | COMPLETE | 15 frames extracted from the actual master and a matching shot list |
| 04 Approved identity | COMPLETE | The seven source files match the existing approved files byte for byte. The opening uses the four-second animation. The close uses the approved tagline. |
| 05 Character animation | COMPLETE | Mira, shopkeeper and rider drawn and animated in cast.cjs and scenes.cjs |
| 06 Mobile recordings | COMPLETE | 864 × 1728 Android videos and stills. See recording-notes.md for the demo setup. |
| 07 Motion graphics | COMPLETE | Scene drawing, timed edits, title and touch animation, phone masks, portrait layout and transitions |
| 08 Voice-over | COMPLETE | English WAV and MP3, six original synthesized takes and the edit in audio.cjs |
| 09 Music and sound design | COMPLETE | Original Sound instrumental, effects, cue track and 48 kHz stereo mix |
| 10 Subtitles | COMPLETE | SRT and WebVTT for the 102-second film and 30-second cut. Full film has 24 cues and promo has eight. |
| 11 Editable project | COMPLETE | Node, Canvas and FFmpeg source and build instructions. The captured media is included. |
| 12 Captioned master | COMPLETE | FirstStore.mp4, 1920 × 1080, 3,060 frames |
| Clean master | COMPLETE | FirstStore-clean.mp4, 1920 × 1080, same length and mix. On-screen instructions remain. |
| Portrait edit | COMPLETE | FirstStore-vertical.mp4, 1080 × 1920, recomposed graphics and camera |
| Promotional cut | COMPLETE | FirstStore-30s.mp4, 1920 × 1080, 900 frames |
| UHD master | COMPLETE | FirstStore-4K.mp4, 3840 × 2160, 3,060 frames. Animation and type rendered at UHD. Original media retains source detail. |
| QA report | COMPLETE | See checks.json and caption-check.json for measurements. |
| Delivery ZIP | COMPLETE | Twelve production folders, with the temporary frame cache, device, app builds and dependencies excluded |

## What the demonstration establishes

- **COMPLETE** for the recorded customer and partner UI paths. The isolated Android copy displays the catalog, cart, saved address, item charges, fee, cash payment, confirmation, acceptance, item picking and packed order. The same example basket appears on both sides. The film includes no public release claim, URL, sign-in secrets or real customer record.
- **PARTIAL** for end-to-end operational coverage. The UI used synthetic responses. The rider handover, progress dots and doorstep exchange are illustrations of the implemented flow. No real delivery took place. The two code steps are present in RiderPortal.kt and rider.routes.ts. The exact status wording is simplified for the animation.
- **UNVERIFIED** for service availability, account sign-in, dispatch, cross-device synchronization and physical delivery. Any displayed delivery estimate, price or location belongs to the fictional example.
- **NOT APPLICABLE** for a download prompt or publishing. The production stays local.

## Picture, sound and captions

The final MP4s were decoded using FFmpeg with errors treated as failures. The verification script checks H.264, 30 fps, YUV 4:2:0, frame count, dimensions, duration, stereo AAC and peak amplitude. The contact sheets and selected frames were visually reviewed for colour, logo use, legibility, character continuity and overlays. The main narration and promo were auditioned, including the retimed phrases and cut points. Frame sampling does not guarantee inspection of every individual frame.

The 102-second versions share an identical encoded audio track. The full-length decoded stereo peaks reach −3.57 dBFS. The short cut peaks at −4.04 dBFS.

The demo uses real captures with variable frame intervals. Holds and edited timing let a viewer read the interface. The animated rings are editorial touch cues. The shopkeeper passage changes slightly in vocal tone across the generated takes. The sample peaks in checks.json are dBFS, measured after decoding. The caption check compares text and timecodes, verifies speech in every full-length cue and flags audio outside a cue that exceeds 0.01 RMS for at least 60 ms, measured in 10 ms windows. The final check found no such intervals. It measures timing at the phrase level.

