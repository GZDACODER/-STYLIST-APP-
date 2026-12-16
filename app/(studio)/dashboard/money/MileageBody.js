// Money → Mileage (0089 SQL): drives for work in the period on screen, and
// what they're worth at the rate per mile. Each trip keeps the rate it was
// saved with; the rate is a setting here (default $0.70 a mile).
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/money";
import { formatDate } from "@/lib/availability";
import { formatRate, mileageCents } from "@/lib/taxes";
import { loadMoneySettings } from "@/lib/taxData";
import { exampleMoney, examplesOn } from "@/lib/examples";
import { ExampleTag } from "@/components/dash/Example";
import SubmitButton from "@/components/SubmitButton";
import PageGuide from "@/components/guide/PageGuide";
import AddPanel from "../shell/AddPanel";
import { MileageRateForm, TripForm } from "./TaxForms";
import { deleteTrip } from "./taxActions";

export default async function MileageBody({ userId, period, today }) {
  const supabase = await createClient();
  const [settings, { data, error }, { count }] = await Promise.all([
    loadMoneySettings(supabase, userId),
    supabase
      .from("mileage_trips")
      .select("id, trip_on, from_place, to_place, reason, miles, rate_per_mile, created_at")
      .gte("trip_on", period.from)
      .lte("trip_on", period.to)
      .order("trip_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("mileage_trips").select("id", { count: "exact", head: true }),
  ]);
  const trips = data || [];
  const examples = !error && !count && (await examplesOn(supabase, userId)) ? exampleMoney(today).trips : [];
  const miles = Math.round(trips.reduce((a, t) => a + Number(t.miles), 0) * 10) / 10;
  const cents = trips.reduce((a, t) => a + mileageCents(t.miles, t.rate_per_mile), 0);
  const rateText = formatRate(settings.mileageRate);
  const rows = [...trips, ...examples];

  return (
    <section className="card tx-tab">
      <PageGuide guideKey="money_mileage" button={false} />
      <div className="mn-tab-head">
        <h2>Mileage</h2>
        <AddPanel id="add-trip" label="Add a trip" title="Add a trip" className="button small">
          <p className="muted small-text">Drives for work: supply runs, house calls, classes, a second location.</p>
          <TripForm today={today} rateText={rateText} />
        </AddPanel>
      </div>
      {(error || !settings.ready) && <p className="message error">Mileage isn&apos;t set up yet (0089 SQL).</p>}
      <dl className="mn-lines">
        <div>
          <dt>Miles in {period.label}</dt>
          <dd>{miles.toLocaleString("en-US")}</dd>
        </div>
        <div>
          <dt>Mileage deduction</dt>
          <dd>{formatPrice(cents)}</dd>
        </div>
      </dl>
      <div className="tx-rate">
        <MileageRateForm rate={settings.mileageRate} />
        <p className="muted small-text">
          Check the IRS rate each January and change it here. New trips use the new rate; trips already saved keep theirs.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="muted small-text">No trips in {period.label}. Tap Add a trip after a drive for work.</p>
      ) : (
        <ul className="rq-list">
          {rows.map((t) => (
            <li key={t.id} className={t.example ? "mn-row is-example" : "mn-row"}>
              <p className="rq-head">
                <span>
                  {t.from_place} to {t.to_place}
                  {t.example && <ExampleTag />}
                </span>
                <strong>{formatPrice(mileageCents(t.miles, t.rate_per_mile))}</strong>
              </p>
              <p className="muted small-text">
                {formatDate(t.trip_on)}, {Number(t.miles)} miles at {formatRate(t.rate_per_mile)}. {t.reason}
              </p>
              {!t.example && (
                <div className="tx-row-actions">
                  <details className="tx-edit">
                    <summary className="link-button small-text">Edit</summary>
                    <TripForm today={today} trip={t} rateText={rateText} />
                  </details>
                  <form action={deleteTrip}>
                    <input type="hidden" name="id" value={t.id} />
                    <SubmitButton className="link-button small-text" pendingText="Removing...">
                      Remove
                    </SubmitButton>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
