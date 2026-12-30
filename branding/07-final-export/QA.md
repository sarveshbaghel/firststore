# FirstStore V02 · quality assurance

The review covers exported artwork and file playback. The original V02 files were preserved. All design files are outside the application.

| Deliverable | Status | Verification |
| --- | --- | --- |
| 01 approved primary | COMPLETE | SVG, PNG and JPG copies match the approved files byte for byte. |
| 02–08 and 10–18 | COMPLETE | 17 static designs including the primary. Each has SVG, PNG and JPG. The index lists the individual files. |
| 08 tagline | COMPLETE | The approved words “Fast. Reliable. Local.” are drawn as vector outlines. |
| 09 endorsement | NOT APPLICABLE | Omitted by owner instruction. |
| 15 mobile and web exports | COMPLETE | Checked Android adaptive XML and PNG layers, five legacy densities, iOS opaque PNGs and regular and maskable PWA PNGs. |
| 16 favicon and desktop ICO | COMPLETE | Verified the seven embedded PNG entries against their individual files at 16, 24, 32, 48, 64, 128 and 256 px. |
| 19 MP4 | COMPLETE | H.264, 1920 × 1080, 30 fps, 120 decoded frames, 4 seconds. White background. |
| 19 WebM | COMPLETE | VP9, 1920 × 1080, 30 fps, 120 decoded frames. Alpha metadata present. Decoding with libvpx confirmed alpha values from 0 to 255. |
| 19 GIF | COMPLETE | 720 × 405, 60 frames, 15 fps nominal. Measured loop 3.99 seconds after GIF time quantization. |
| 19 animated SVG | COMPLETE | Native SVG animation sampled in Chrome at five times, including the final hold. |
| 19 Lottie | COMPLETE | 14 vector layers. Sampled with lottie-web in Chrome at the same five times. No external media. |
| 19 final frame | COMPLETE | 1920 × 1080 transparent PNG matches frame 119. |
| Guide, overview and usage | COMPLETE | Seven PDF pages, a 2640 × 3438 collection sheet and linked placement reference. Reviewed the rendered layouts and thumbnail labels. |
| File index, QA and ZIP | COMPLETE | Checked relative document links, file inventory and extracted ZIP bytes. |

## Checks performed

- Compared each static SVG's original path data against the corresponding V02 bag or lettering paths. The additional tagline is separate. All vector files parse as XML, with no external images, live lettering or embedded bitmaps.
- Rendered the 17 static designs, checked distinct image content and inspected the collection at presentation size. Examined the tiny favicon set and launcher graphics separately. The F monogram intentionally shares the bag silhouette. The horizontal layout reduces the height of the symbol relative to the name.
- Decoded all PNG and JPG files. Checked each static PNG against a fresh vector rendering, verified the correct aspect ratio and checked alpha ranges. The green square and white app tile are opaque by design. The watermark peaks at 46/255 alpha. JPGs use 4:4:4 chroma.
- Verified PWA artwork fits the maskable safe circle. Parsed the Android adaptive resources and rendered their path data against the 432 px layer proofs. Standard and adaptive launchers are separate.
- The silent animation uses the approved layers. The final composition holds from frame 93 through 119. Each encoded final frame differed from the reference by less than 0.2 levels per RGB channel on average on a 0–255 scale after compositing over white and matching dimensions. The SVG and Lottie samples at frames 14, 40, 66, 89 and 119 measured below 0.06 on the same scale.
- The original primary files and favicon copies are duplicated intentionally for convenient format and platform access. No rejected concepts or working renders are included.

## Verification limits

Physical print results, native iOS and Android playback, installed launcher appearance and integration into a live website are UNVERIFIED. The checks here concern files, browser playback and decoded video. Test on target devices and proof physical stock before publishing. No production integration was performed.
