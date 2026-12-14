# NutriSense demo tour

A guided, clickable tour of every NutriSense & N.E.X.U.S. feature, built for the thesis presentation. The phone in the middle is a working copy of the app screens, with demo data only.

It runs the same logic as the app:

- the WHO growth engine, using the WHO 2006 LMS tables;
- the ifls5-lr-2 risk model, exported from the NUTRISENSE-APP repository;
- the Table 4.9 triage rules;
- the NutriScan dish ranking (`backend/app/ai/kitchen.py`), checked against the app on 300 random kitchens.

## Open it

Open `index.html` in a browser. It works offline, apart from the web fonts. To serve it instead:

```bash
cd nutrisensetourapp
python3 -m http.server 8000
# open http://localhost:8000
```

## Modes

| Mode | What it does |
| --- | --- |
| Home | One-line pitch and the four users |
| Story | A self-playing, cinematic walk through one child's case (about 2 minutes): the phone taps, drags and types by itself while a strip shows the case moving from the mother to the Kader, health office, doctor and locker. Space pauses, arrows step, Esc opens the current feature to try |
| Demo | All 21 features in 26 steps, under 10 minutes: one or two key things to try per feature, each with a spotlight in the phone. The other 43 steps stay in explore mode and the step menu |
| Quick | The 10 steps that matter most for judges, about 5 minutes |
| Explore | Use any feature freely, with its details beside the phone |
| All steps | Jump to any step, grouped by chapter. Numbered steps are the 10-minute demo; “+” steps are extras |

Left and right arrow keys move between steps, so a presentation clicker works. Esc switches from the guided tour to explore mode. The button at the top right enters full screen.

## Files

| File | Contents |
| --- | --- |
| `index.html` | Page layout and styles |
| `tour.js` | The app screens, their logic and the tour engine |
| `data.js` | WHO LMS tables, the risk model, foods, the 40 recipes, NutriScan prices and nutrients, the Buku KIA schedule, development milestones and SSGI 2024 district figures |
| `nutriscan.js` | NutriScan's ranking: from the foods at home to the best dish, what to buy and why |
| `food/` | A picture of each of the 40 dishes (credits below) |
| `nutrisenseRisk.js` | The app's risk model scorer |
| `shots.js` and `shots/` | Real app screenshots and their thesis figure captions |

What is simplified compared with the full app: Nuri's answers are fixed examples, the NutriScan photo is simulated (Nuri always "sees" egg, spinach, rice and carrot), the free-text symptom check uses the keyword rules only, and the K1–K6 schedule is simplified. Each simplification is stated on its stop.

## Dish pictures

34 of the 40 dish pictures are example photos of similar dishes from Wikimedia Commons under free licences (CC0, public domain, CC BY, CC BY-SA); 6 are AI-generated pictures (Canva AI). Each picture's author and licence are shown on its recipe, labelled "Contoh foto" or "Gambar AI". The full list with source links is in [FOOD_PHOTO_CREDITS.md](https://github.com/ironken12/NUTRISENSE-APP/blob/main/docs/FOOD_PHOTO_CREDITS.md).
