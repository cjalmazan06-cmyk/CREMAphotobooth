# Crema Photobooth
Photo strips on a thermal printer, from the browser. Separate from the POS.

## Publish (free)
1. New public GitHub repo, upload all files to the root.
2. Settings > Pages > Deploy from branch > main / root.
3. Open the https link in Chrome, then Add to Home screen.
After editing files, bump CACHE in sw.js (raise the number by one) so devices update.

## Connect
Main printer: Xprinter XP-58IIB (58 mm, ESC/POS, 90 mm/s). Pick the model in Printer settings; other printers are in the same list.
- **USB (recommended for the Xprinter):** plug in the printer's own power and the USB cable (OTG cable on a phone), tap "USB printer", pick it. Fastest and steadiest.
- **Bluetooth:** tap "Bluetooth printer" and pick it from the list. Only works if the printer uses Bluetooth LE. If it is not listed, it uses classic Bluetooth: on a computer, pair it in system settings and use "Serial / paired"; a phone needs the USB cable.
- Run Test print. Gibberish or nothing: change Printer model, or set Transfer speed to Safe.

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

## Designs
Classic, Receipt, Boarding pass, Breaking news, Now playing. Customers pick one after choosing a style. Staff: Home tab > Customer styles > tick the designs to offer (tick one to skip the choice), or pick one under Design.

- **Boarding pass (landscape)**: a wide ticket (photos in a row, tear-off stub with barcode). It is printed turned 90 degrees, so the roll only feeds the ticket's length (about 120 mm for 3 photos) and no blank paper is used. Turn the strip sideways to read it. On colour sheets it stays landscape and two stack on a 4x6.

- **Picking a design**: on phones the designs form a swipe carousel with arrows, a "Swipe to see more designs (2 of 6)" hint and a small wiggle on arrival. On the review screen customers can tap **Change design** to see their own photos in every design.
- **Print text**: nothing prints smaller than 14 dots, and the photo code is 20-22 dots bold so it stays readable on 58 mm paper.

## GIF and Boomerang
Staff: Settings > "GIF and Boomerang" > tick which extras to offer. Customers then see **GIF: On/Off** and **Boomerang: On/Off** buttons on the Get ready screen.
- Needs **Auto-save** on. Files are saved as `<code>-gif.gif` and `<code>-boomerang.gif` next to the strip (digital only, not printed).
- Chrome may ask once to allow multiple downloads: tap Allow.

## Colour printers (future-ready)
- Printer model **Colour printer** (or Output = Colour) renders the strip at 300 dpi on a paper size you choose (4x6, 5x7, A6, A4, mini, square, wide). "Two strips per 4x6" fits a double sheet.
- Today it prints through the system print dialog, so any colour printer installed on the device works. For no dialog, run Chrome with `--kiosk-printing` and set the default printer.
- Adding a direct driver: call `Printer.register('id',{label:'Name',kind:'image',connect(){ Printer.link={kind:'image',name:'Name',async send(canvas,{copies,paper}){/* send canvas */}}; return Printer.link }})`. A button appears under Colour printer drivers.

## Files (upload all 16)
index.html, themes.js, app.js, printer.js, kiosk.js, stickers.js, sw.js, manifest.webmanifest, icon.svg, README.md, mobile.js, icon-192.png, icon-512.png, icon-maskable.png
