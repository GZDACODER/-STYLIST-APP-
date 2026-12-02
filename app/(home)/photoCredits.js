// The photographs on the homepage: where each one is used, who took it, and
// its licence. All are from Pexels under the Pexels License (free to use;
// attribution isn't required, but we give it). The files are compressed
// .webp copies in public/home/photos/, at the widths listed.
const LANDSCAPE = [640, 1024, 1600];
const PORTRAIT = [480, 800, 1200];
const LICENCE = "Pexels License";
const LICENCE_URL = "https://www.pexels.com/license/";

export const PHOTOS = {
  beardTrim: {
    file: "beard-trim",
    widths: LANDSCAPE,
    ratio: [1600, 1067],
    alt: "A barber's hand trims an older client's grey beard with scissors while he sits back with his eyes closed",
    photographer: "RDNE Stock project",
    page: "https://www.pexels.com/photo/7697315/",
    use: "Hero",
  },
  barberLaughing: {
    file: "barber-laughing",
    widths: PORTRAIT,
    ratio: [1200, 1799],
    alt: "In black and white, a barber and the young man in his chair both laughing in the middle of a cut",
    photographer: "Kinz-studio Photographe",
    page: "https://www.pexels.com/photo/man-getting-a-haircut-at-a-barbershop-19028071/",
    use: "Regulars come first",
  },
  curling: {
    file: "curling",
    widths: LANDSCAPE,
    ratio: [1600, 1067],
    alt: "In black and white, a woman smiles and talks while her stylist curls her hair with a tong",
    photographer: "DIATAZI Priscille",
    page: "https://www.pexels.com/photo/grayscale-photo-of-hand-curling-the-woman-s-hair-10663710/",
    use: "A Saturday in the book",
  },
  scissors: {
    file: "scissors",
    widths: LANDSCAPE,
    ratio: [1600, 1067],
    alt: "Close up: hair-cutting scissors standing in holes drilled in a wooden station, round brushes beside them",
    photographer: "cottonbro studio",
    page: "https://www.pexels.com/photo/black-and-silver-skeleton-key-on-brown-wooden-table-3992874/",
    use: "What's included",
  },
  barbershop: {
    file: "barbershop",
    widths: LANDSCAPE,
    ratio: [1600, 1067],
    alt: "A small barbershop in window light: one barber at work on a client while the next client waits in a chair with his phone",
    photographer: "RDNE Stock project",
    page: "https://www.pexels.com/photo/7697230/",
    use: "For your shop",
  },
  braids: {
    file: "braids",
    widths: PORTRAIT,
    ratio: [1200, 1800],
    alt: "Long curled braids being finished by hand, outdoors in the sun",
    photographer: "Adenir Figueiredo Carvalho",
    page: "https://www.pexels.com/photo/styling-braided-hair-in-rio-de-janeiro-28383173/",
    use: "Made for your trade: hair",
  },
  barberComb: {
    file: "barber-comb",
    widths: LANDSCAPE,
    ratio: [1600, 1067],
    alt: "A barber combs an older man's short grey hair beside a curtained window",
    photographer: "RDNE Stock project",
    page: "https://www.pexels.com/photo/7697661/",
    use: "Made for your trade: barbering",
  },
  tattoo: {
    file: "tattoo",
    widths: PORTRAIT,
    ratio: [1200, 1800],
    alt: "Gloved hands hold a rotary tattoo machine against a client's shoulder",
    photographer: "Adrian Camilo",
    page: "https://www.pexels.com/photo/a-close-up-shot-of-a-tattoo-artist-tattooing-a-client-15130381/",
    use: "Made for your trade: tattoo",
  },
  tutor: {
    file: "tutor-laughing",
    widths: LANDSCAPE,
    ratio: [1600, 1067],
    alt: "A teenage girl laughs as she talks with her tutor at a desk, a pen and her notebook of sketches between them",
    photographer: "Karolina Grabowska (Kaboompics)",
    page: "https://www.pexels.com/photo/a-woman-teaching-her-students-7692559/",
    use: "Made for your trade: tutoring",
  },
  tip: {
    file: "tip",
    widths: LANDSCAPE,
    ratio: [1600, 1067],
    alt: "A smiling older client in a straw hat, still in the chair, hands folded bills to his barber",
    photographer: "RDNE Stock project",
    page: "https://www.pexels.com/photo/close-up-of-man-giving-money-7697710/",
    use: "The price list",
  },
  barberChair: {
    file: "barber-chair",
    widths: PORTRAIT,
    ratio: [1200, 1800],
    alt: "An empty black leather barber chair in daylight, a mirror and curtained windows behind it",
    photographer: "RDNE Stock project",
    page: "https://www.pexels.com/photo/a-black-leather-barber-chair-7697709/",
    use: "Keep your book full",
  },
};

export const PHOTO_LICENCE = { name: LICENCE, url: LICENCE_URL };

// The full list, in the order the photos appear on the page.
export const PHOTO_CREDITS = Object.values(PHOTOS).map((p) => ({
  use: p.use,
  photographer: p.photographer,
  page: p.page,
  licence: LICENCE,
}));

// src and srcSet for an <img>.
export function photoSources(p) {
  const base = `/home/photos/${p.file}`;
  return {
    src: `${base}-${p.widths[1]}.webp`,
    srcSet: p.widths.map((w) => `${base}-${w}.webp ${w}w`).join(", "),
    width: p.ratio[0],
    height: p.ratio[1],
  };
}
