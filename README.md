# Cyberattacks of 2026

Turn the Earth and click a light. A card opens and tells you what was attacked there, when, and who was blamed.

**[Open the globe](https://chhavi-gg.github.io/cyber-attack-globe/)**

![The Earth from space, with a coloured light on each place that was attacked](docs/globe.jpg)

| Before you start | |
| --- | --- |
| **Who it's for** | Anyone who wants to see a year of cyberattacks in one picture. No technical knowledge needed |
| **Know first** | Nothing to explore it. JavaScript to change it |
| **Why it matters** | Seventy-eight news stories are hard to picture. On a globe you can see where and when |
| **At the end** | You can explore the attacks, and see how a plain list becomes a 3D story |
| **Time and cost** | 5 minutes to explore, a weekend to change. Free |

There are 78 attacks in 39 countries, all from 2026. Every one links to the page it came from.

## How to use it

| To do this | Do that |
|---|---|
| Turn the Earth | Drag it |
| Go closer | Scroll or pinch |
| Read about an attack | Click or tap its light |
| See one month | Click a month below the Earth |
| Watch the year go by | Press **Play the year** |
| Hide a kind of attack | Click its name |
| Find a company or country | Press **See the list** and type |

| A card for one attack | The list |
|---|---|
| ![A card beside Kobe, Japan](docs/card.jpg) | ![The list of attacks beside the Earth](docs/list.jpg) |

## What the colours mean

| Kind | What happened |
|---|---|
| Shut down | Services or machines stopped working |
| Stolen data | Private information was taken |
| Ransomware | Files were locked and money was demanded |
| Tampering | Something people trust was changed to do harm |
| Stolen money | Money was taken |
| Sabotage | The aim was to break something |

## Three ideas to try

- **Easy:** Find the attack closest to where you live and read its source.
- **Medium:** Add a missing attack, with a link that proves it.
- **Harder:** Make your own globe from a list you care about, such as festivals or rivers.

## Where this is used at work

Newsrooms, security teams and data designers turn lists into pictures like this.

## Next step

Make your first 3D scene in [three.js, Step by Step](https://github.com/chhavi-gg/threejs-step-by-step), or see the whole route in [the AR/VR path](https://github.com/chhavi-gg/xr-developer-roadmap).

## How it works

![One attack becomes a place, a day and a colour, and then a light on the globe](docs/how.jpg)

- **From a map to a ball.** Latitude and longitude become a point on the Earth in [`geo.js`](src/geo.js). Lights in the same city are pushed apart a little, so each one can be clicked.
- **Day and night.** The Earth has two pictures. The side facing the Sun shows the day picture, and the dark side shows city lights. See [`earth.js`](src/earth.js).
- **Space.** The Milky Way, the stars, three galaxies, the Moon and five satellites are in [`space.js`](src/space.js). The Moon's distance and the size of the satellites are not to scale.

## About the list

- It is a selection of well reported attacks, not every attack of the year. December has the most because more recent reports were easier to find.
- The date is the day an attack happened or the day it was made public.
- A light stands on the city of the organisation, or on the main place that was affected.
- "Who did it?" repeats what the source says. Being blamed is not the same as being proved guilty.

Found a mistake? Open an issue with a link to a better source.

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

## Add an attack

Add one entry to [`data/attacks.json`](data/attacks.json), in date order:

```json
{"date": "2026-05-04", "who": "Name", "place": "City, Country", "lat": 51.5, "lon": -0.12,
 "kind": "stolen-data", "what": "What happened, in one or two sentences.", "blamed": "",
 "source": "Name of the page", "url": "https://..."}
```

Then run `node --test`. It tells you if something is missing.

## Tested

Clicking, dragging, the months, the filters, the search and the year tour were tested in Chrome at computer and phone sizes. VR was tested in an emulated Meta Quest 3. Not yet tried on a real headset or in AR.

## Credits

- Pictures of the Earth, clouds, Moon and Milky Way: [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were resized, and the colours and sharpness of some were adjusted.
- [three.js](https://threejs.org), MIT.

The code is under the MIT licence. See [LICENSE](LICENSE).
