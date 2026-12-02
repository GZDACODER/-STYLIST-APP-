// "Page not found" and "Something went wrong" (not-found.js, error.js), in
// the Stone look. Scoped to .nf, and written into those two pages only (not
// imported as a stylesheet), so no other page loads it.
export const NOT_FOUND_CSS = `
.nf {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  padding: 40px max(20px, env(safe-area-inset-left));
  background: #ede8e0;
  color: #161514;
  /* The Stone faces when the page already has them (arriving from another
     Clientele page), else the site's grotesk: no extra font loads here. */
  font-family: "Schibsted Grotesk", var(--font-sans), "Helvetica Neue", Arial, sans-serif;
  color-scheme: light;
  -webkit-font-smoothing: antialiased;
}

html:has(.nf),
body:has(.nf) {
  background: #ede8e0;
}

.nf-main {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
}

.nf-mark {
  margin: 0 0 48px;
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.03em;
}

.nf h1 {
  position: relative;
  margin: 0 0 16px;
  padding-bottom: 20px;
  font-family: inherit;
  font-size: clamp(2.25rem, 8vw, 3rem);
  font-weight: 500;
  line-height: 1.02;
  letter-spacing: -0.04em;
  color: #161514;
}

.nf h1::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1px;
  background: #161514;
  transform-origin: left center;
}

.nf p {
  margin: 0 0 28px;
  font-family: "Newsreader", Georgia, serif;
  font-size: 1.25rem;
  line-height: 1.4;
  color: #625e56;
}

.nf-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.nf .nf-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 50px;
  padding: 0 24px;
  border: 1px solid #2b2a28;
  border-radius: 2px;
  background: #2b2a28;
  color: #f7f4ee;
  font: inherit;
  font-size: 1rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}

.nf .nf-button.is-quiet {
  background: transparent;
  color: #161514;
}

.nf :focus-visible {
  outline: 2px solid #161514;
  outline-offset: 3px;
}

@keyframes nf-draw {
  from {
    transform: scaleX(0);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .nf h1::after {
    animation: nf-draw 1s cubic-bezier(0.22, 1, 0.36, 1) 0.15s backwards;
  }
}
`;
