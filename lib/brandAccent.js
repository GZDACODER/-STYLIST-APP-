// A pro's brand colour on their booking pages, made safe to read on the
// Stone page (warm stone #EDE8E0, ink #161514, charcoal #2B2A28).
//
// The colour drives the main button, links and the chosen service, date and
// time. It only colours text where the text stays AA (4.5:1). A colour too
// pale to show as a button on stone (a pastel) leaves the button charcoal and
// is used for thin marks on dark surfaces instead; a colour too pale or too
// dark for text keeps text in ink. No colour: the Stone defaults in book.css
// (charcoal buttons, brass marks).

const STONE = [237, 232, 224];
const TINT = [227, 221, 210];
const INK = [22, 21, 20];
const CHARCOAL = [43, 42, 40];
const LIGHT = [247, 244, 238];
const BRASS = [156, 122, 69];

function rgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]) {
  const f = (v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));

// The colours book.css reads, worked out from the pro's hex. null if there
// is no usable colour (book.css then uses the Stone defaults).
export function accentColors(input) {
  const c = rgb(input);
  if (!c) return null;
  const onStone = contrast(c, STONE);
  // Does it stand apart from the stone page as a filled shape? Judged by
  // contrast: a bright yellow can look different from stone and still vanish
  // against it (about 1:1), so it doesn't count.
  const showsAsFill = onStone >= 1.5;
  const onFill = contrast(c, LIGHT) >= contrast(c, INK) ? LIGHT : INK;
  const fillOk = showsAsFill && contrast(c, onFill) >= 4.5;
  const tint = mix(c, STONE, 0.12);
  // Text in the colour must read on the stone, the darker tint behind notes,
  // and the chosen row's tint. A colour that nearly does is deepened a little
  // toward ink (keeping its hue); one far off is left for marks only.
  const readsOn = (x) => [STONE, TINT, tint].every((bg) => contrast(x, bg) >= 4.5);
  let text = INK;
  for (let t = 0; t <= 0.4001; t += 0.05) {
    const x = mix(INK, c, t);
    if (readsOn(x)) {
      text = x;
      break;
    }
  }
  return {
    accent: hex(c),
    // Thin rules and marks on stone: the colour itself when it shows,
    // charcoal when it would vanish (a pastel).
    // Thin lines need about 3:1 to show; a lighter colour uses its readable
    // deeper shade, or charcoal.
    mark: onStone >= 3 ? hex(c) : text !== INK ? hex(text) : hex(CHARCOAL),
    // The main button and the chosen time and date.
    fill: fillOk ? hex(c) : hex(CHARCOAL),
    onFill: fillOk ? hex(onFill) : hex(LIGHT),
    // Links and highlighted words: the colour (or a deeper shade of it)
    // only where it reads at AA.
    text: hex(text),
    // The chosen service row: a whisper of the colour on stone.
    tint: hex(tint),
    // A rule on the charcoal panel: brass when the colour is too dark to show.
    onDark: contrast(c, CHARCOAL) >= 2 ? hex(c) : hex(BRASS),
  };
}

// As inline CSS custom properties for a wrapper element, or undefined.
export function accentStyle(input) {
  const a = accentColors(input);
  if (!a) return undefined;
  return {
    "--accent": a.accent,
    "--accent-mark": a.mark,
    "--accent-fill": a.fill,
    "--on-accent": a.onFill,
    "--accent-text": a.text,
    "--accent-tint": a.tint,
    "--accent-on-dark": a.onDark,
  };
}
