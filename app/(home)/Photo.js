// A photograph set like a magazine page: the picture in its frame, and an
// optional caption under it. (Pexels doesn't require credit, and the owner
// chose not to show it; who took each photo is kept in photoCredits.js.) The picture sits in a
// slightly taller layer (.st-drift) so it can drift more slowly than the
// page as you scroll (StoneMotion.js) without its edges ever showing.
import { photoSources } from "./photoCredits";

export default function Photo({ photo, className = "", sizes, priority = false, drift = 0, children }) {
  const { src, srcSet, width, height } = photoSources(photo);
  return (
    <figure className={`st-fig ${className}`}>
      <div className="st-ph">
        <div className="st-drift" data-drift={drift || undefined}>
          <img
            src={src}
            srcSet={srcSet}
            sizes={sizes}
            width={width}
            height={height}
            alt={photo.alt}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding={priority ? "sync" : "async"}
          />
        </div>
      </div>
      {children && (
        <figcaption className="st-cap" data-reveal={priority ? undefined : "cap"}>
          {children}
        </figcaption>
      )}
    </figure>
  );
}
