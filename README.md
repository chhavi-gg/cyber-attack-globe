# Reported Cyber Incidents in 2026

Turn the Earth, click a country, then click a dot. You see which company or organisation was hit, when, what is known, and where it was reported.

**[Open the globe](https://chhavi-gg.github.io/cyber-attack-globe/)**

![The Earth at night with city lights, country borders and small groups of coloured dots](docs/globe.jpg)

| Before you start | |
| --- | --- |
| **Who it's for** | Anyone who wants to see a year of cyber incidents in one picture. No technical knowledge needed |
| **Know first** | Nothing to explore it. JavaScript to change it |
| **Why it matters** | Two thousand reports are hard to picture. On a globe you can see where and when |
| **At the end** | You can look up a company or country, and judge how strong the evidence is |
| **Time and cost** | 5 minutes to explore, a weekend to change. Free |

The globe opens with 2,208 source-backed reports. Another 692 need review. They stay hidden until you turn them on, and they are not confirmed attacks.

## How to use it

| To do this | Do that |
|---|---|
| Turn the Earth | Drag it |
| Go closer | Scroll or pinch. Groups hidden behind a larger neighbour appear |
| Read a report | Click or tap a country to open it. Then pick a dot, or a company from the list, and turn its four cards |
| Find a company or country | Press **Companies and filters** and type |
| Compare countries | Press **Countries** in the same panel |
| Filter | Choose a country, sector, month, category or evidence level |
| See one month | Click a month below the Earth |
| Watch the year go by | Press **Play the year** |

| A company's card | Countries |
|---|---|
| ![A card with the source, the evidence and the address](docs/card.jpg) | ![The list of countries beside the Earth](docs/list.jpg) |

## What the colours mean

| Category | What it means |
|---|---|
| Shut down | Services or machines stopped working |
| Data breach / unauthorized access | Private information was reached or taken |
| Ransomware | Files were locked, or money was demanded |
| Tampering | Something people trust was changed to do harm |
| Stolen money | Money was taken |
| Sabotage | The aim was to break something |

Grey dots need review.

## Read this before you quote a number

- A report is not always one attack. One break-in at a supplier can produce many reports.
- Some sources give only a month. The card then says "day unknown".
- Many sources name only a country. Dots are spread evenly inside a country, so a dot never marks an address or the place where it happened.
- A company's address is not proof that the attack happened there. No dot shows where attackers were.
- Being blamed is not the same as being proved guilty.

The full method and every source are on the [About the data](https://chhavi-gg.github.io/cyber-attack-globe/about.html) page.

## Three ideas to try

- **Easy:** Find a report from your country and read its source.
- **Medium:** Turn on the reports that need review and find a better source for one.
- **Harder:** Make your own globe from a list you care about, such as festivals or rivers.

## Where this is used at work

Newsrooms, security teams and data designers turn lists into pictures like this.

## Next step

Make your first 3D scene in [three.js, Step by Step](https://github.com/chhavi-gg/threejs-step-by-step), or see the whole route in [the AR/VR path](https://github.com/chhavi-gg/xr-developer-roadmap).

## How it works

![One attack becomes a place, a day and a colour, and then a dot on the globe](docs/how.jpg)

- **From a map to a ball.** Latitude and longitude become a point on the Earth in [`geo.js`](src/geo.js).
- **Click any land.** The page knows the outline of every country, so it can tell which one is under your pointer. See [`land.js`](src/land.js). The outlines are from Natural Earth, in its version for India. Make them again with [`borders.mjs`](tools/borders.mjs).
- **Dots.** In the world view, more dots mean more reports. Inside a country there is one dot for each report. `spreadInside` starts them far apart, then moves each one to the middle of the land nearest to it. See [`dots.js`](src/dots.js).
- **Night and day.** Most of the Earth is in the night, with city lights. The Sun lights one edge. See [`earth.js`](src/earth.js).
- **Space.** The Milky Way, the stars, three galaxies, the Moon and five satellites are in [`space.js`](src/space.js). The Moon's distance and the size of the satellites are not to scale.
- **Quick to open.** The page first loads a small file with names, dates and places. The details of a month load when you open a report. See [`build.mjs`](tools/build.mjs).
- **Filters.** Every filter is in one short function, `matches`, in [`geo.js`](src/geo.js).

## Run it on your computer

You need [Node.js](https://nodejs.org).

```
git clone https://github.com/chhavi-gg/cyber-attack-globe.git
cd cyber-attack-globe
npx serve .
```

Open the address it prints. There is nothing to build. The first visit needs the internet, because three.js loads from a CDN.

Check the list and the maths:

```
node --test
```

## Change the data

[`data/attacks.json`](data/attacks.json) is the full file. The page loads smaller files made from it, so it opens quickly. After a change, make them again and run the checks:

```
node tools/build.mjs
node --test
```

A new entry needs its own `id`, a source link, and an honest `date_basis`, `map_anchor_type` and `evidence_tier`. Copy an entry like yours and change it. The checks tell you if something is missing.

## Tested

Clicking, the list, every filter, the review switch, the search, the months and the year tour were tested in Chrome, and the layout was checked at computer and phone sizes. VR was tested in a simulated Meta Quest 3. Not yet tried on a real headset or in AR.

## Credits

- **Data from Comparitech Ransomware Intelligence Platform (ransomware.comparitech.com)**, and the other sources on the [About the data](https://chhavi-gg.github.io/cyber-attack-globe/about.html) page. Each keeps its own licence.
- Pictures of the Earth, clouds, Moon and Milky Way: [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were resized, and the colours and sharpness of some were adjusted.
- [three.js](https://threejs.org), MIT.

The code is under the MIT licence. See [LICENSE](LICENSE).
