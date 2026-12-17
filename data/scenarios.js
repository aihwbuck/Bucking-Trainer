/* Training scenarios. Stems are illustrative, built to teach one idea each.
   Positions: feet from the butt. Diameters: inches inside bark.
   Faces: A = top, B = facing you, C = bottom, D = back (hidden). */
window.BUCK_SCENARIOS = [
  {
    id: "read-the-stem",
    tag: "Core skill",
    title: "Read the stem before you cut",
    brief: "A red oak stem with a clean butt and knots higher up. Place your cuts, then compare with the best pattern.",
    species: "Red oak",
    stem: {
      length: 34, dButt: 21, dTop: 12.5, flare: { extra: 1.5, length: 3 },
      defects: [
        { type: "knot", at: 17.2, face: "A", size: 2.5 },
        { type: "knot", at: 21.8, face: "C", size: 2 },
        { type: "knot", at: 25.6, face: "A", size: 2 },
        { type: "knot", at: 29.4, face: "B", size: 2.5 },
        { type: "knot", at: 31.8, face: "D", size: 2 }
      ]
    },
    notes: [
      "Butt is clear and sound for the first 17 ft.",
      "Knots begin at about 17 ft and spread round the stem.",
      "Sweep is under 1 in."
    ],
    lesson: "The butt log carries most of the value, and its small end decides the grade. A 16 ft butt log tapers to a 16 in small end and makes #2 Prime; stopping at 11 ft keeps an 18 in small end and makes #1 Prime. Above it, short logs fitted between the knots beat one long knotty log."
  },
  {
    id: "volume-vs-value",
    tag: "Volume vs value",
    title: "Give up volume to gain value",
    brief: "A short, large, clean butt with two knots near 13 ft. Is the longest log the most valuable one?",
    species: "Red oak",
    stem: {
      length: 17.5, dButt: 21, dTop: 18,
      defects: [
        { type: "knot", at: 13.2, face: "A", size: 2 },
        { type: "knot", at: 13.7, face: "C", size: 2 }
      ]
    },
    notes: [
      "Large, clean butt up to about 13 ft.",
      "Two knots at 13–14 ft, on the top and bottom faces.",
      "Only 17.5 ft of merchantable stem."
    ],
    lesson: "A 16 ft log takes in both knots and drops to #2 Saw. Stopping below the knots keeps all four faces clear and makes #1 Prime: about a fifth less wood, more than twice the dollars. The leftover top is too short to sell, and that is fine."
  },
  {
    id: "butt-rot",
    tag: "Rare case",
    title: "Rot in the butt: jump it",
    brief: "Rot shows on the butt end and sounds hollow for the first 2 ft. Where does the first cut go?",
    species: "Red oak",
    stem: {
      length: 34.5, dButt: 22, dTop: 15, flare: { extra: 1.5, length: 3 },
      defects: [
        { type: "rot", from: 0, to: 2, label: "Butt rot, sounded to 2 ft" },
        { type: "knot", at: 24.5, face: "B", size: 2 },
        { type: "knot", at: 28.0, face: "C", size: 2 },
        { type: "knot", at: 31.5, face: "A", size: 2.5 }
      ]
    },
    notes: [
      "Dark rot on the butt end, about a third of the diameter.",
      "Hollow sound when struck, to about 2 ft up.",
      "Clean bark from 2 ft to 24 ft."
    ],
    lesson: "Cut the rot off first, even though it wastes 2 ft. A log with rot in it is cull and worth nothing; jumping the butt saves the most valuable log in the stem."
  },
  {
    id: "heavy-sweep",
    tag: "Extreme case",
    title: "Heavy sweep: cut at the bend",
    brief: "A clean stem with a sharp dogleg between 11 and 14 ft. A long log across the bend loses volume to the sweep deduction.",
    species: "Red oak",
    stem: {
      length: 33, dButt: 19, dTop: 15,
      sweep: { points: [[0, 0], [11, 0], [14, 10], [33, 10]] },
      defects: []
    },
    notes: [
      "Dogleg from 11 to 14 ft: the top sits about 10 in off the butt’s line.",
      "Straight and clean below and above the bend.",
      "No knots visible."
    ],
    lesson: "Sweep is measured on each log. A 16 ft butt log across the dogleg loses about a fifth of its volume to the sweep deduction. Cutting in the bend gives straighter logs, even if it wastes a little wood there."
  }
];
