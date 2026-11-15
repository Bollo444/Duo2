// Edge Function – creates a Stripe Checkout session for Premium.
//
// Hardened:
// - Caller must be authenticated; the couple id comes from the caller's profile.
// - Redirect URLs come from APP_ORIGIN, never from the caller-supplied Origin.
// - CORS is restricted to APP_ORIGIN; internal errors are not echoed back.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import Stripe from "https://esm.sh/stripe@12.0.0?target=deno"

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
  apiVersion: "2022-11-15",
  httpClient: Stripe.createFetchHttpClient(),
})

const APP_ORIGIN = (Deno.env.get("APP_ORIGIN") ?? "").replace(/\/$/, "")
const PRICE_ID = Deno.env.get("STRIPE_PREMIUM_PRICE_ID") ?? ""

function corsHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  }
  if (APP_ORIGIN) headers["Access-Control-Allow-Origin"] = APP_ORIGIN
  return headers
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders() })
  }

  if (!APP_ORIGIN || !PRICE_ID) {
    console.error("[stripe-checkout] APP_ORIGIN or STRIPE_PREMIUM_PRICE_ID is not configured")
    return new Response(JSON.stringify({ error: "Checkout is not configured" }), {
      headers: { ...corsHeaders(), "Content-Type": "application/json" },
      status: 503,
    })
  }

  const authorization = req.headers.get("Authorization")
  if (!authorization) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      headers: { ...corsHeaders(), "Content-Type": "application/json" },
      status: 401,
    })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authorization } } },
    )

    const { data: { user } } = await supabaseClient.auth.getUser()
    if (!user) throw new Error("Unauthorized")

    const { data: profile } = await supabaseClient
      .from("profiles")
      .select("couple_id")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!profile?.couple_id) throw new Error("No couple found")

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [{ price: PRICE_ID, quantity: 1 }],
      mode: "subscription",
      success_url: `${APP_ORIGIN}/?premium_success=true`,
      cancel_url: `${APP_ORIGIN}/?premium_cancel=true`,
      customer_email: user.email,
      client_reference_id: profile.couple_id,
      metadata: {
        couple_id: profile.couple_id,
        user_id: user.id,
      },
    })

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders(), "Content-Type": "application/json" },
      status: 200,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error"
    console.error("[stripe-checkout] Error:", message)
    const status = message === "Unauthorized" ? 401 : message === "No couple found" ? 403 : 500
    return new Response(JSON.stringify({ error: status === 500 ? "Could not start checkout" : message }), {
      headers: { ...corsHeaders(), "Content-Type": "application/json" },
      status,
    })
  }
})
