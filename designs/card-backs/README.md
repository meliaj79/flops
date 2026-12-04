# Card back designs

The source artwork for the card backs in Customise.

- `irish-open.svg` / `irish-open.make.js`: the Irish Open back. Run `node irish-open.make.js` to regenerate the SVG.
- `wsop.svg`, `wsop.scan.jpg` and `wsop.trace.py`: the WSOP / Bicycle back, traced from the scan. Run `pip install potracer pillow numpy`, then `python3 wsop.trace.py`. A higher-resolution scan gives a sharper border.

The app uses the images in `backs/` (`irish-open.webp`, `wsop.webp`). They're 500×700 renders of these SVGs, with the fonts built in. After changing a design, render it again into `backs/`.

**Irish Open and WSOP are for personal use only. Remove them (the files here, `backs/`, and the `irish` / `wsop` entries in `looks.js`) before an App Store or Google Play release.**
