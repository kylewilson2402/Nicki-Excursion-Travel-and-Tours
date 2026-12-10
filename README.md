# Nicki's Excursion Travel & Tours

Website for Nicki's private tour and transfer business in Jamaica. Built by Kyonic Designs.

## Highlights

- **Cinematic video hero** cut from Nicki's own tour footage (triptych on desktop, full screen reel on phones)
- **Fully rendered 3D Jamaica** (Three.js): real coastline from Natural Earth, terrain modelled on the island's ranges with Blue Mountain Peak calibrated to 2,256 m, animated sea, drifting clouds, map clustering, region fly throughs and a little black van that drives to each stop
- **15 tour stops**, each with a photo gallery, history note from Nicki, tips and credits
- **Trip builder** that sends the chosen stops, date, pickup and group size straight to Nicki on WhatsApp
- Island Cruiser brand system: Bungee, Yellowtail and Bricolage Grotesque, flag gold, green and Nicki's uniform red

## Editing content

| What | Where |
|---|---|
| Tours, facts, tips, photos | `js/data.js` (generated; edit directly) |
| Reviews | `REVIEWS` array in `js/main.js` |
| Guest wall photos | `wall` array in `js/main.js`, files in `assets/photos` |
| Phone and email | `index.html` and `WA` in `js/main.js` |

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

No build step. Plain HTML, CSS and ES modules; Three.js is vendored in `vendor/`.

## Photo credits

Tour and guest photos belong to Nicki's Excursion Travel & Tours. Location photos are from Wikimedia Commons under the licenses listed on the site (footer, "Photo credits") and load from Wikimedia's servers.

## Custom domain

When the domain is ready, add a `CNAME` file containing the domain and point the domain's DNS at GitHub Pages.
