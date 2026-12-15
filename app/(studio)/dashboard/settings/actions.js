"use server";

import { policyOrDefault } from "@/lib/depositPolicy";
import { checkNewOpeningsSafely } from "@/lib/followers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isValidTimeZone } from "@/lib/availability";
import { cleanContactEmail, cleanFacebook, cleanInstagram, cleanPhone } from "@/lib/profileLinks";
import { tiktokUrl, websiteUrl } from "@/lib/profileShared";
import { planErrorMessage } from "@/lib/plan";
import { DEMO_LOCKED, isDemo } from "@/lib/demo";

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Saves the profile fields that were sent (Settings shows them in parts:
// Business, Booking page, Email); fields not sent are left as they are.
export async function saveSettings(prevState, formData) {
  const has = (name) => formData.has(name);
  const businessName = String(formData.get("business_name") || "").trim();
  const slug = String(formData.get("slug") || "").trim().toLowerCase();
  const timezone = String(formData.get("timezone") || "").trim();
  const tagline = String(formData.get("tagline") || "").trim();
  const firstName = String(formData.get("first_name") || "").trim();
  const replyEmail = String(formData.get("reply_email") || "").trim().toLowerCase();

  if (has("business_name")) {
    if (!businessName) return { error: "Please enter your business name." };
    if (businessName.length > 100) return { error: "Business name is too long." };
  }
  if (has("slug") && (slug.length < 3 || slug.length > 40 || !SLUG_PATTERN.test(slug))) {
    return {
      error:
        "Your link can use lowercase letters, numbers and single dashes (3 to 40 characters), like cuts-by-sam.",
    };
  }
  if (has("timezone") && !isValidTimeZone(timezone)) return { error: "Please pick your time zone." };
  if (tagline.length > 120) return { error: "Please keep the tagline to 120 characters." };
  if (firstName.length > 50) return { error: "Please keep your first name to 50 characters." };
  if (replyEmail && (replyEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyEmail))) {
    return { error: "That reply email doesn't look right. Leave it empty to use your login email." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };

  const main = {};
  if (has("business_name")) main.business_name = businessName;
  if (has("slug")) main.slug = slug;
  if (has("timezone")) main.timezone = timezone;
  if (Object.keys(main).length) {
    const { error } = await supabase.from("stylists").update(main).eq("id", user.id);
    if (error) {
      // 23505 = "unique violation": another stylist already has this link.
      if (error.code === "23505") return { error: "That link is already taken. Try another." };
      return { error: error.message };
    }
  }

  // Each saved on its own, so the rest still saves before its SQL is run.
  const extras = [
    ["tagline", { tagline }, "the tagline", "0013_tagline.sql"],
    ["first_name", { first_name: firstName }, "your first name", "0015_first_name.sql"],
    ["reply_email", { reply_email: replyEmail }, "the email for client replies", "0027_reply_email.sql"],
  ];
  for (const [field, update, label, file] of extras) {
    if (!has(field)) continue;
    const { error } = await supabase.from("stylists").update(update).eq("id", user.id);
    // (Before the reply email SQL, an empty field is fine: replies use the login email.)
    if (error && !(field === "reply_email" && !replyEmail)) {
      revalidatePath("/dashboard", "layout");
      return {
        error: `Your other settings were saved, but not ${label}. Run supabase/migrations/${file} in Supabase first.`,
      };
    }
  }

  // Name, link and time zone show up across the whole dashboard.
  revalidatePath("/dashboard", "layout");
  return { success: "Saved." };
}

const DEPOSIT_TYPES = ["none", "fixed", "percent"];

export async function saveDeposits(prevState, formData) {
  const enabled = formData.get("deposits_enabled") === "on";
  const policy = String(formData.get("cancellation_policy") || "").trim();
  if (policy.length > 2000) return { error: "The cancellation policy is too long (2,000 characters max)." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  const [{ data: stylist }, { data: services, error: servicesError }] = await Promise.all([
    supabase.from("stylists").select("stripe_charges_enabled").eq("id", user.id).maybeSingle(),
    supabase.from("services").select("id, name, price_cents"),
  ]);
  if (servicesError) return { error: servicesError.message };
  if (enabled && !stylist?.stripe_charges_enabled) {
    return { error: "Connect your Stripe account first, then turn deposits on." };
  }

  // Check every service's deposit before saving anything.
  const updates = [];
  for (const service of services) {
    const type = String(formData.get(`deposit_type_${service.id}`) || "none");
    if (!DEPOSIT_TYPES.includes(type)) return { error: "Please pick a deposit type." };

    const amountText = String(formData.get(`deposit_amount_${service.id}`) || "").trim();
    const amount = Number(amountText);
    let depositAmount = 0;

    if (type === "fixed") {
      if (!amountText || !Number.isFinite(amount) || amount < 0.5) {
        return { error: `${service.name}: the deposit must be at least $0.50.` };
      }
      // Stored in cents, like prices.
      depositAmount = Math.round(amount * 100);
      if (depositAmount > service.price_cents) {
        return { error: `${service.name}: the deposit can't be more than the price.` };
      }
    } else if (type === "percent") {
      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        return { error: `${service.name}: the percent must be a whole number from 1 to 100.` };
      }
      depositAmount = amount;
    }
    updates.push({ id: service.id, deposit_type: type, deposit_amount: depositAmount });
  }

  const results = await Promise.all([
    supabase
      .from("stylists")
      // Taking deposits always comes with a policy clients can read.
      .update({ deposits_enabled: enabled, cancellation_policy: enabled ? policyOrDefault(policy) : policy })
      .eq("id", user.id),
    ...updates.map(({ id, ...values }) => supabase.from("services").update(values).eq("id", id)),
  ]);
  const failed = results.find((r) => r.error);
  if (failed) return { error: failed.error.message };

  revalidatePath("/dashboard/settings", "layout");
  if (!enabled) return { success: "Saved. Deposits are off, so clients book without paying." };
  if (!updates.some((u) => u.deposit_type !== "none")) {
    return { success: "Saved. Deposits are on, but no service has a deposit yet." };
  }
  return { success: "Saved. Clients now pay a deposit when they book." };
}

export async function saveRegulars(prevState, formData) {
  const after = Number(formData.get("auto_regular_after"));
  const regularsOnly = formData.get("regulars_only") === "on";
  if (!Number.isInteger(after) || after < 0 || after > 50) {
    return { error: "Please pick a number of appointments." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  const { error } = await supabase
    .from("stylists")
    .update({ auto_regular_after: after, regulars_only: regularsOnly })
    .eq("id", user.id);
  if (error) return { error: planErrorMessage(error) || error.message };

  // Apply the new number straight away. Quietly: clients made Regulars by a
  // change of this number get no rewards invite (0087 SQL). Before that SQL
  // is run there are no invites, so the plain version does the same.
  let { data: promoted, error: refreshError } = await supabase.rpc("refresh_my_regulars_quietly");
  if (refreshError) ({ data: promoted } = await supabase.rpc("refresh_my_regulars"));

  revalidatePath("/dashboard/settings", "layout");
  revalidatePath("/dashboard/clients");
  const notes = [];
  if (regularsOnly) notes.push("Only Regulars (and invited clients) can book online.");
  if (after === 0) notes.push("You'll pick your Regulars by hand.");
  else if (promoted > 0) {
    notes.push(`${promoted} ${promoted === 1 ? "client is" : "clients are"} now Regulars.`);
  }
  // Turning Regulars-only off opens times to everyone: alert followers.
  await checkNewOpeningsSafely(user.id);
  return { success: ["Saved.", ...notes].join(" ") };
}

const RESCHEDULE_CHOICES = [0, 2, 12, 24, 48, 72, 168];

export async function saveReschedule(prevState, formData) {
  const hours = Number(formData.get("reschedule_cutoff_hours"));
  if (!RESCHEDULE_CHOICES.includes(hours)) return { error: "Please pick an option." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  const { error } = await supabase
    .from("stylists")
    .update({ reschedule_cutoff_hours: hours })
    .eq("id", user.id);
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") {
      return { error: "Run supabase/migrations/0030_reschedule.sql in Supabase first, then try again." };
    }
    return { error: error.message };
  }

  revalidatePath("/dashboard/settings", "layout");
  return { success: "Saved." };
}

// ---------- Your business: cover photo, Instagram, location ----------

// The message for a failed save. Before the step 10 SQL is run, the columns
// don't exist yet (42703 from Postgres, PGRST204 from Supabase's API).
function saveError(error) {
  if (error.code === "42703" || error.code === "PGRST204") {
    return "Run supabase/migrations/0014_cover_and_links.sql in Supabase first, then try again.";
  }
  return error.message;
}

// Cover photos live in the stylist's own folder: covers/<their id>/cover-<time>.jpg
const COVER_FILE = /^cover-\d{10,16}\.jpg$/;

// Deletes the stylist's older cover photos, keeping `keepPath` (if any).
async function removeOldCovers(supabase, userId, keepPath) {
  const { data: files, error } = await supabase.storage.from("covers").list(userId, { limit: 100 });
  if (error) {
    console.error("Couldn't list old cover photos", error);
    return;
  }
  // Only cover photos: the logo (logo-*) lives in the same folder.
  const old = (files || [])
    .filter((file) => file.name.startsWith("cover-"))
    .map((file) => `${userId}/${file.name}`)
    .filter((path) => path !== keepPath);
  if (old.length) {
    const { error: removeError } = await supabase.storage.from("covers").remove(old);
    if (removeError) console.error("Couldn't delete old cover photos", removeError);
  }
}

// Step 1 of an upload: the server (where the stylist's login is always
// available) asks Storage for a one-time upload link into their own folder.
// The browser then sends the photo straight to Storage with it, so big photos
// don't pass through the website.
export async function startCoverUpload() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };

  const path = `${user.id}/cover-${Date.now()}.jpg`;
  const { data, error } = await supabase.storage.from("covers").createSignedUploadUrl(path);
  if (error) {
    console.error("Couldn't start cover photo upload", error);
    if (/bucket not found/i.test(error.message)) {
      return {
        error:
          "The \"covers\" storage bucket is missing. Run supabase/migrations/0014_cover_and_links.sql in Supabase, then try again.",
      };
    }
    if (/row-level security|policy|unauthorized|403/i.test(error.message)) {
      return {
        error:
          "Supabase didn't allow the upload. Run supabase/migrations/0014_cover_and_links.sql in Supabase again (it sets up the upload rules), then try again.",
      };
    }
    return { error: `The photo couldn't be uploaded: ${error.message}` };
  }
  return { path: data.path, token: data.token };
}

// Step 2: after the browser has uploaded the photo, save its link.
export async function saveCoverPhoto(path) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };

  const filePath = String(path || "");
  const [folder, fileName, ...rest] = filePath.split("/");
  if (folder !== user.id || rest.length || !COVER_FILE.test(fileName || "")) {
    return { error: "That photo didn't upload properly. Please try again." };
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from("covers").getPublicUrl(filePath);

  const { error } = await supabase
    .from("stylists")
    .update({ cover_photo_url: publicUrl })
    .eq("id", user.id);
  if (error) {
    console.error("Couldn't save cover photo link", error);
    await supabase.storage.from("covers").remove([filePath]);
    return { error: saveError(error) };
  }

  await removeOldCovers(supabase, user.id, filePath);
  revalidatePath("/dashboard/settings", "layout");
  revalidatePath("/book", "layout");
  return { success: "Cover photo saved. It's on your booking page now." };
}

export async function removeCoverPhoto() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };

  const { error } = await supabase
    .from("stylists")
    .update({ cover_photo_url: "" })
    .eq("id", user.id);
  if (error) return { error: saveError(error) };

  await removeOldCovers(supabase, user.id, null);
  revalidatePath("/dashboard/settings", "layout");
  revalidatePath("/book", "layout");
  return { success: "Cover photo removed." };
}

export async function saveBusinessLinks(prevState, formData) {
  const instagram = cleanInstagram(formData.get("instagram"));
  const location = String(formData.get("location") || "").trim();

  if (instagram === null) {
    return { error: "Please enter your Instagram name, like @cutsbysam, or leave it empty." };
  }
  if (location.length > 200) return { error: "Please keep the location to 200 characters." };
  const tiktokText = String(formData.get("tiktok") || "").trim();
  const tiktok = tiktokText ? tiktokUrl(tiktokText)?.replace("https://www.tiktok.com/@", "") || null : "";
  if (tiktok === null) return { error: "That TikTok name doesn't look right (like @yourname)." };
  const facebook = cleanFacebook(formData.get("facebook"));
  if (facebook === null) return { error: "Please enter your Facebook page link (like facebook.com/yourpage), or leave it empty." };
  const websiteText = String(formData.get("website") || "").trim();
  const website = websiteText ? websiteUrl(websiteText) : "";
  if (website === null) return { error: "That website doesn't look right (like yourwebsite.com)." };
  const contactPhone = cleanPhone(formData.get("contact_phone"));
  if (contactPhone === null) return { error: "Please check the phone number." };
  const contactEmail = cleanContactEmail(formData.get("contact_email"));
  if (contactEmail === null) return { error: "Please check the email address." };
  const showMap = formData.get("show_map") === "on";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };

  const { error } = await supabase
    .from("stylists")
    .update({ instagram, location })
    .eq("id", user.id);
  if (error) return { error: saveError(error) };
  // The rest (0082 SQL; profile's TikTok and website columns).
  const { error: moreError } = await supabase
    .from("stylists")
    .update({ tiktok: tiktok || null, website: website || null, facebook, contact_phone: contactPhone, contact_email: contactEmail, show_map: showMap })
    .eq("id", user.id);
  if (moreError) return { error: saveError(moreError) };

  revalidatePath("/dashboard/settings", "layout");
  revalidatePath("/book", "layout");
  return { success: "Saved." };
}

// Settings → Business: "Clear all examples" (false) / "Restore examples" (true).
export async function setShowExamples(formData) {
  const on = formData.get("on") === "true";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from("stylists").update({ show_examples: on }).eq("id", user.id);
  if (error) console.error("Couldn't change examples", error.message);
  revalidatePath("/dashboard", "layout");
}

// ---------- Logo and brand colour (0083 SQL) ----------
const LOGO_FILE = /^logo-\d{10,16}\.(png|jpg|webp)$/;

// Step 1 of a logo upload: a one-time upload link for covers/<id>/logo-123.<ext>.
export async function startLogoUpload(ext) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const type = ["png", "jpg", "webp"].includes(ext) ? ext : "png";
  const path = `${user.id}/logo-${Date.now()}.${type}`;
  const { data, error } = await supabase.storage.from("covers").createSignedUploadUrl(path);
  if (error) return { error: `The logo couldn't be uploaded: ${error.message}` };
  return { path: data.path, token: data.token };
}

async function removeOldLogos(supabase, userId, keepPath) {
  const { data: files } = await supabase.storage.from("covers").list(userId, { limit: 100 });
  const old = (files || [])
    .filter((file) => file.name.startsWith("logo-"))
    .map((file) => `${userId}/${file.name}`)
    .filter((path) => path !== keepPath);
  if (old.length) await supabase.storage.from("covers").remove(old);
}

// Step 2: save the uploaded logo's link.
export async function saveLogo(path) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const filePath = String(path || "");
  const [folder, fileName, ...rest] = filePath.split("/");
  if (folder !== user.id || rest.length || !LOGO_FILE.test(fileName || "")) {
    return { error: "That logo didn't upload properly. Please try again." };
  }
  const {
    data: { publicUrl },
  } = supabase.storage.from("covers").getPublicUrl(filePath);
  const { error } = await supabase.from("stylists").update({ logo_url: publicUrl }).eq("id", user.id);
  if (error) {
    await supabase.storage.from("covers").remove([filePath]);
    return { error: saveError(error) };
  }
  await removeOldLogos(supabase, user.id, filePath);
  revalidatePath("/dashboard/settings", "layout");
  revalidatePath("/book", "layout");
  return { success: "Logo saved. It's on your booking page now." };
}

export async function removeLogo() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const { error } = await supabase.from("stylists").update({ logo_url: "" }).eq("id", user.id);
  if (error) return { error: saveError(error) };
  await removeOldLogos(supabase, user.id, null);
  revalidatePath("/dashboard/settings", "layout");
  revalidatePath("/book", "layout");
  return { success: "Logo removed." };
}

// The brand colour for buttons and highlights on the booking page ("" = gold).
export async function saveAccentColor(prevState, formData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  if (isDemo(user)) return { error: DEMO_LOCKED };
  const reset = formData.get("reset") === "1";
  const color = reset ? "" : String(formData.get("accent_color") || "").trim().toLowerCase();
  if (color && !/^#[0-9a-f]{6}$/.test(color)) return { error: "Please pick a colour." };
  const { error } = await supabase.from("stylists").update({ accent_color: color }).eq("id", user.id);
  if (error) return { error: saveError(error) };
  revalidatePath("/dashboard/settings", "layout");
  revalidatePath("/book", "layout");
  return { success: color ? "Colour saved." : "Back to the standard gold." };
}
