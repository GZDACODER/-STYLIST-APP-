// Admin → Workflows: one of the two diagrams in docs/diagrams/
// (workflows, system-map), for the iframe and "Open full screen". Owner
// only (ADMIN_EMAILS); anyone else, and any other name, gets a 404.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { diagramResponse } from "@/lib/diagramsServer";

export const dynamic = "force-dynamic";

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request, { params }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isAdmin(user)) return notFound();
  const { name } = await params;
  try {
    return (await diagramResponse(name)) || notFound();
  } catch {
    return new NextResponse("This diagram couldn't be loaded.", { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }
}
