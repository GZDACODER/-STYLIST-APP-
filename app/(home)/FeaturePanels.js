// Six of the menu's items as living glass panels: each one has a small
// animation of its own (a calendar filling, a deposit counting in, the
// waitlist passing a time down the chain, a reminder going out, the money
// curve drawing, regulars-only times). The animations are CSS only, run
// while the panel is on screen (Atmosphere.js sets data-in) and not at all
// with reduced motion. The tilt and the gold sheen that follows a pointer
// or finger come from Atmosphere.js too ([data-tilt]).
//
// A server component: the words are the menu's, and render without JS.

function Calendar() {
  return (
    <div className="fx-cal">
      {Array.from({ length: 20 }, (_, i) => (
        <span key={i} style={{ "--d": `${((i * 7) % 20) * 0.11}s` }} />
      ))}
    </div>
  );
}

function Deposit() {
  const digits = Array.from({ length: 10 }, (_, i) => <span key={i}>{i}</span>);
  return (
    <div className="fx-dep">
      <p className="fx-dep-amount">
        <span>$</span>
        <span className="fx-roll fx-roll-a">{digits}</span>
        <span className="fx-roll fx-roll-b">
          {digits}
          <span>0</span>
        </span>
      </p>
      <p className="fx-dep-paid">Paid</p>
    </div>
  );
}

function Waitlist() {
  return (
    <div className="fx-wait">
      <span className="fx-wait-line" />
      <span className="fx-wait-bead" />
      {["L", "I", "N", "C"].map((n, i) => (
        <span key={n} className="fx-wait-dot" style={{ "--i": i }}>
          {n}
        </span>
      ))}
    </div>
  );
}

function Reminder() {
  return (
    <div className="fx-rem">
      <p className="fx-rem-bubble">
        <span>Reminder</span> Tomorrow, 10:00
      </p>
      <p className="fx-rem-sent">Sent</p>
    </div>
  );
}

function Money() {
  return (
    <div className="fx-money">
      <svg viewBox="0 0 200 80" preserveAspectRatio="none">
        <defs>
          <linearGradient id="fx-money-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d6b26a" stopOpacity="0.35" />
            <stop offset="1" stopColor="#d6b26a" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="fx-money-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8c6a2c" />
            <stop offset="0.6" stopColor="#d6b26a" />
            <stop offset="1" stopColor="#f6e7bf" />
          </linearGradient>
        </defs>
        <path d="M0 72 C30 70 40 58 62 56 S96 44 118 38 S156 22 200 8 L200 80 L0 80 Z" fill="url(#fx-money-fill)" />
        <path d="M0 72 C30 70 40 58 62 56 S96 44 118 38 S156 22 200 8" fill="none" stroke="url(#fx-money-line)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="fx-money-cover" />
    </div>
  );
}

function Regulars() {
  return (
    <div className="fx-reg">
      {["9:00", "9:45", "10:30", "12:00", "2:15", "4:00"].map((t, i) => (
        <span key={t} className={i % 3 === 1 ? "is-reg" : ""} style={{ "--i": i }}>
          {i % 3 === 1 && <i>★</i>}
          {t}
        </span>
      ))}
    </div>
  );
}

const VISUALS = { calendar: Calendar, deposit: Deposit, waitlist: Waitlist, reminder: Reminder, money: Money, regulars: Regulars };

export default function FeaturePanels({ panels }) {
  return (
    <ul className="cx-panels">
      {panels.map(({ name, kind, what }, i) => {
        const Visual = VISUALS[kind];
        return (
          <li key={name} className={`cx-panel cx-panel-${kind}`} data-reveal data-tilt data-live style={{ "--i": i }}>
            <div className="cx-panel-in">
              <span className="cx-sheen" aria-hidden="true" />
              <div className="cx-panel-visual" aria-hidden="true">
                <Visual />
              </div>
              <h3>{name}</h3>
              <p>{what}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
