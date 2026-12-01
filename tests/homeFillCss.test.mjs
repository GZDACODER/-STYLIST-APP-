// Style guards for the dashboard's Home cards
// (app/(studio)/dashboard/home/homeFill.css) and the homepage's tap targets
// (app/(home)/home.css).
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const shared = readFileSync(new URL("../app/(studio)/dashboard/home/homeFill.css", import.meta.url), "utf8");
const home = readFileSync(new URL("../app/(home)/home.css", import.meta.url), "utf8");
const ruleFor = (css, selector) => {
  const i = css.indexOf(selector);
  return i < 0 ? null : css.slice(i, css.indexOf("}", i));
};
const minHeight = (rule) => Number(rule?.match(/min-height: (\d+)px/)?.[1] || 0);

test("the dashboard card rule outweighs .db .card (stylesheets can load in either order)", () => {
  const rule = ruleFor(shared, ".db .card.hf-card");
  assert.ok(rule, "expected a .db .card.hf-card rule");
  // Stone: a ruled panel, so no edge glow or shadow on the card itself.
  assert.match(rule, /box-shadow: none/);
  assert.match(rule, /margin: 0/);
});

test("the gliding bars are landing-only (the dashboard's bars don't animate on new data)", () => {
  assert.equal(/(^|\n)\s*\.hf-bar-fill\s*\{[^}]*transition/.test(shared), false, "no unscoped .hf-bar-fill transition");
  assert.match(shared, /\.ln \.hf-bar-fill\s*\{[^}]*transition: height/);
});

test("the homepage's buttons are at least 44px tall", () => {
  const rule = ruleFor(home, "\n.st-btn {");
  assert.ok(rule, "expected a .st-btn rule");
  assert.ok(minHeight(rule) >= 44, `.st-btn min-height is ${minHeight(rule)}px`);
});
