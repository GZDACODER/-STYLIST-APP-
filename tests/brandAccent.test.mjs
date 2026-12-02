// A pro's brand colour on the booking pages stays readable (lib/brandAccent.js).
import test from "node:test";
import assert from "node:assert/strict";
import { accentColors, accentStyle, contrast } from "../lib/brandAccent.js";

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const STONE = rgb("#ede8e0");

test("no colour, or a bad one, leaves the Stone defaults", () => {
  assert.equal(accentColors(""), null);
  assert.equal(accentColors("red"), null);
  assert.equal(accentStyle(null), undefined);
});

test("every accent keeps button text and link text at AA", () => {
  for (const c of ["#6e2431", "#f4d9e0", "#141414", "#d0021b", "#ffd400", "#9c7a45", "#00a3ad", "#ffffff", "#000000"]) {
    const a = accentColors(c);
    assert.ok(contrast(rgb(a.fill), rgb(a.onFill)) >= 4.5, `${c} button text`);
    for (const bg of [STONE, rgb("#e3ddd2"), rgb(a.tint)]) assert.ok(contrast(rgb(a.text), bg) >= 4.5, `${c} link text`);
    assert.ok(contrast(rgb("#4a4741"), rgb(a.tint)) >= 4.5, `${c} quiet text on tint`);
    assert.ok(contrast(rgb("#161514"), rgb(a.tint)) >= 4.5, `${c} ink on tint`);
  }
});

test("a red that nearly reads is deepened, keeping its hue", () => {
  const red = accentColors("#d0021b");
  assert.notEqual(red.text, "#161514");
  assert.notEqual(red.text, "#d0021b");
  assert.equal(red.fill, "#d0021b");
});

test("a pastel keeps a charcoal button and ink text; a dark colour fills", () => {
  const pastel = accentColors("#f4d9e0");
  assert.equal(pastel.fill, "#2b2a28");
  assert.equal(pastel.text, "#161514");
  assert.equal(pastel.accent, "#f4d9e0");
  assert.equal(accentColors("#6e2431").onDark, "#9c7a45");
  assert.equal(accentColors("#ffd400").onDark, "#ffd400");
  const dark = accentColors("#141414");
  assert.equal(dark.fill, "#141414");
  assert.equal(dark.onFill, "#f7f4ee");
  // A bright yellow nearly vanishes on stone (about 1:1), so the button and
  // thin lines stay charcoal and text stays ink; the colour shows in the tint.
  const yellow = accentColors("#ffd400");
  assert.equal(yellow.fill, "#2b2a28");
  assert.equal(yellow.mark, "#2b2a28");
  assert.equal(yellow.text, "#161514");
  for (const c of ["#ffd400", "#ffe600", "#7fff00", "#00ffcc"]) {
    const a = accentColors(c);
    assert.ok(contrast(rgb(a.mark), rgb("#ede8e0")) >= 3, `${c} lines show on stone`);
    assert.ok(a.fill === "#2b2a28" || contrast(rgb(a.fill), rgb("#ede8e0")) >= 1.5, `${c} button shows on stone`);
  }
});
