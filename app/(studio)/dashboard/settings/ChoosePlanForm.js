"use client";

// Choose the plan: All-in, monthly or yearly, plus any team members, then
// pay on Stripe. Team members can also be added later.
import { useActionState, useState } from "react";
import { startCheckout } from "./billingActions";
import { FOUNDERS, PLANS } from "@/lib/plans";
import { formatPrice } from "@/lib/money";
import SubmitButton from "@/components/SubmitButton";
import FormMessage from "@/components/FormMessage";

// founderSpots: founders-price spots left (0 = not offered). Monthly only.
export default function ChoosePlanForm({ inTrial, assistantAvailable = false, extraChairs = 0, founderSpots = 0 }) {
  const [state, formAction] = useActionState(startCheckout, null);
  const [interval, setInterval] = useState("month");
  const team = 0;
  const [assistant, setAssistant] = useState(false);

  const yearly = interval === "year";
  const founder = founderSpots > 0 && !yearly;
  const plan = yearly ? PLANS.allin.yearlyCents : founder ? FOUNDERS.monthlyCents : PLANS.allin.monthlyCents;
  const seat = yearly ? PLANS.team.yearlyCents : PLANS.team.monthlyCents;
  const per = yearly ? "/yr" : "/mo";
  const addOn = yearly ? PLANS.assistant.yearlyCents : PLANS.assistant.monthlyCents;
  const chair = yearly ? PLANS.chair.yearlyCents : PLANS.chair.monthlyCents;
  const total = plan + team * seat + extraChairs * chair + (assistant ? addOn : 0);

  return (
    <form action={formAction} className="choose-plan">
      <fieldset className="field">
        <legend>Billing</legend>
        <div className="segmented" role="group">
          {[
            ["month", "Monthly"],
            ["year", "Yearly (2 months free)"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`segment${interval === value ? " checked" : ""}`}
              aria-pressed={interval === value}
              onClick={() => setInterval(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <input type="hidden" name="interval" value={interval} />
      </fieldset>

      <div className="plan-line">
        <div>
          <strong>
            {PLANS.allin.name}, {formatPrice(plan)}
            {per}
          </strong>
          <p className="muted small-text">{PLANS.allin.description}</p>
          {founderSpots > 0 && (
            <p className="small-text">
              <strong>Founders price:</strong>{" "}
              {founder
                ? `${formatPrice(FOUNDERS.monthlyCents)}/mo instead of ${formatPrice(PLANS.allin.monthlyCents)}/mo, locked for ${FOUNDERS.months} months. You're one of the first ${FOUNDERS.spots} pros.`
                : `choose Monthly to get ${formatPrice(FOUNDERS.monthlyCents)}/mo, locked for ${FOUNDERS.months} months.`}
            </p>
          )}
        </div>
      </div>

      {extraChairs > 0 && (
        <p className="muted small-text">
          Your shop: {extraChairs} extra {extraChairs === 1 ? "chair" : "chairs"} at {formatPrice(chair)}
          {per} each, on the same plan. Chairs added or removed later change it automatically.
        </p>
      )}

      {/* Team members are replaced by shop chairs (Shop page): none for new plans. */}
      <input type="hidden" name="team_members" value="0" />

      {assistantAvailable && (
        <label className="check-row">
          <input
            type="checkbox"
            name="assistant"
            checked={assistant}
            onChange={(e) => setAssistant(e.target.checked)}
          />
          <span>
            <strong>Add the Assistant</strong> ({formatPrice(addOn)}
            {per}). Ask about your schedule and make changes in your own words.
          </span>
        </label>
      )}

      <p className="plan-total">
        Total: <strong>
          {formatPrice(total)}
          {per}
        </strong>
        {(team > 0 || extraChairs > 0 || assistant) && (
          <span className="muted small-text">
            {" "}
            ({formatPrice(plan)}
            {team > 0 && ` + ${team} × ${formatPrice(seat)}`}
            {extraChairs > 0 && ` + ${extraChairs} × ${formatPrice(chair)} chairs`}
            {assistant && ` + ${formatPrice(addOn)} Assistant`})
          </span>
        )}
        {inTrial && (
          <span className="muted small-text">
            {" "}
            You won&apos;t be charged until your free trial ends.
          </span>
        )}
      </p>
      <SubmitButton pendingText="Opening Stripe...">Continue to payment</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
