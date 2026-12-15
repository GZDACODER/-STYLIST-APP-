"use client";

import { useActionState } from "react";
import SubmitButton from "@/components/SubmitButton";
import FormMessage from "@/components/FormMessage";
import { turnMondayListOff } from "./actions";

export default function TurnOff({ pass }) {
  const [state, action] = useActionState(turnMondayListOff, null);
  if (state?.success) return <p className="message success">{state.success}</p>;
  return (
    <form action={action}>
      <input type="hidden" name="p" value={pass} />
      <SubmitButton pendingText="Turning off...">Turn it off</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
