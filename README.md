# Crema Photobooth
Photo strips on a thermal printer, from the browser. Separate from the POS.

## Publish (free)
1. New public GitHub repo, upload all files to the root.
2. Settings > Pages > Deploy from branch > main / root.
3. Open the https link in Chrome, then Add to Home screen.
After editing files, bump CACHE in sw.js (raise the number by one) so devices update.

## Connect
- Turn the printer on. Do not connect it in another app.
- Tap "Find Bluetooth printer" and pick it from the list.
- Run Test print. Gibberish or nothing: switch Printer type, or raise Send speed delay.

## Compatibility
| Setup | Works? |
|---|---|
| Android / Windows / Mac, Chrome or Edge, Bluetooth LE printer | Yes |
| Printer with Classic Bluetooth only | Not in the list. Pair in system settings, try the serial button (browser support varies) |
| iPhone / iPad (Safari, Chrome) | No Bluetooth. Use System print or Save both versions |
| Printers with their own private protocol (e.g. some label makers) | May connect but not print |

## Booth mode
- Connect the printer, then tap Start booth mode. Double tap the shop name to return.
- Customer styles: tick which layouts customers see, or add your own.
- Strips save as CODE.jpg (colour) and CODE-print.png (thermal) in Downloads.

## Files (upload all 13)
index.html, app.js, printer.js, kiosk.js, stickers.js, sw.js, manifest.webmanifest, icon.svg, README.md, mobile.js, icon-192.png, icon-512.png, icon-maskable.png
