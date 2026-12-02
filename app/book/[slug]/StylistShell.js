// The waitlist, claim, gift, deposit, cancel and reschedule pages: a smaller
// version of the booking page's panel (the pro's cover photo, or charcoal,
// with their name), next to the page on wide screens and on top on phones.
// The pro's logo, if they have one, heads the page.
import { displayName, httpsUrl, loadBookingHeader } from "@/lib/bookingHeader";
import { loadBrand } from "@/lib/bookingBrand";

export default async function StylistShell({ slug, children }) {
  const [header, brand] = await Promise.all([loadBookingHeader(slug), loadBrand(slug)]);
  const name = displayName(header?.business_name);
  const photo = httpsUrl(header?.cover_photo_url);

  return (
    <div className="bk-layout bk-layout-small">
      {name && <h1 className="visually-hidden">{name}</h1>}
      {photo ? (
        <figure className="bk-visual bk-plate bk-plate-photo">
          <img className="bk-plate-img" src={photo} alt="" decoding="async" />
          <figcaption className="bk-plate-name">{name}</figcaption>
        </figure>
      ) : (
        name && (
          <div className="bk-visual bk-plate" aria-hidden="true">
            <span className="bk-plate-name">{name}</span>
          </div>
        )
      )}
      <div className="bk-flow">
        {brand.logo && <img className="bk-logo bk-logo-small" src={brand.logo} alt="" decoding="async" />}
        {children}
      </div>
    </div>
  );
}
