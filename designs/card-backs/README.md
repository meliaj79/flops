# Card back designs

Approved designs waiting to be added to the Customise screen. The app doesn't use them yet.

- `irish-open.svg`: the Irish Open back (final version). It's for personal use only and must be removed before an App Store release.
- `irish-open.make.js`: the script that generates the SVG (`node irish-open.make.js`).

The SVG uses web fonts (Barlow Semi Condensed and Montserrat). Before it ships, convert the text to outlines so the card renders the same without the fonts loaded.

- `wsop.svg`: the WSOP / Bicycle back (final version), traced from the scan. It's for personal use only and must be removed before an App Store release.
- `wsop.scan.jpg` and `wsop.trace.py`: the source scan and the script that traces it into the SVG (`pip install potracer pillow numpy`, then `python3 wsop.trace.py`). A higher-resolution scan gives a sharper border.
