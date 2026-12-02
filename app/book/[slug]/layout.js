import { loadBookingHeader as loadHeader } from "@/lib/bookingHeader";
import { loadBrand } from "@/lib/bookingBrand";
import { accentStyle } from "@/lib/brandAccent";
import { instagramUrl, locationUrl } from "@/lib/profileLinks";
import GuideProvider from "@/components/guide/GuideProvider";

// The name and links for the top bar: a separate, read-only call, so every
// booking page (booking, waitlist, claim, paid) can show it. The pro's brand
// colour (lib/brandAccent.js) is set here, so it carries through every step.

export default async function StylistBookingLayout({ children, params }) {
  const { slug } = await params;
  const [header, brand] = await Promise.all([loadHeader(slug), loadBrand(slug)]);
  const instagram = instagramUrl(header?.instagram);
  const location = locationUrl(header?.location);

  return (
    <div className="bk-brand" style={accentStyle(brand.accent)}>
      <div className="bk-bar">
        {/* Before the step 10 SQL is run there's no header data: the bar stays
            empty rather than showing the wrong thing. */}
        <span className="bk-bar-name">{header?.business_name || ""}</span>
        {(instagram || location) && (
          <nav className="bk-bar-links" aria-label={`${header.business_name} links`}>
            {instagram && (
              <a href={instagram} target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
            )}
            {location && (
              <a href={location} target="_blank" rel="noopener noreferrer">
                Location
              </a>
            )}
          </nav>
        )}
      </div>
      {/* First-visit tips for clients (lib/guides.js). */}
      <GuideProvider mode="client" scope={slug}>
        <main className="bk-main">{children}</main>
      </GuideProvider>
    </div>
  );
}
