// File created: 2026-02-19T04:48:44-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Stripe Checkout Edge Function – Creates a checkout session for Premium.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import Stripe from "https://esm.sh/stripe@12.0.0?target=deno"

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2022-11-15",
      httpClient: Stripe.createFetchHttpClient(),
})

const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

serve(async (req) => {
      if (req.method === "OPTIONS") {
            return new Response("ok", { headers: corsHeaders })
      }

      try {
            const supabaseClient = createClient(
                  Deno.env.get("SUPABASE_URL") ?? "",
                  Deno.env.get("SUPABASE_ANON_KEY") ?? "",
                  { global: { headers: { Authorization: req.headers.get("Authorization")! } } }
            )

            const { data: { user } } = await supabaseClient.auth.getUser()
            if (!user) throw new Error("Unauthorized")

            // Get the user's couple_id
            const { data: profile } = await supabaseClient
                  .from("profiles")
                  .select("couple_id")
                  .eq("user_id", user.id)
                  .single()

            if (!profile?.couple_id) throw new Error("No couple found")

            // Create Stripe checkout session
            const session = await stripe.checkout.sessions.create({
                  payment_method_types: ["card"],
                  line_items: [
                        {
                              price: Deno.env.get("STRIPE_PREMIUM_PRICE_ID"),
                              quantity: 1,
                        },
                  ],
                  mode: "subscription",
                  success_url: `${req.headers.get("origin")}/?premium_success=true`,
                  cancel_url: `${req.headers.get("origin")}/?premium_cancel=true`,
                  customer_email: user.email,
                  client_reference_id: profile.couple_id, // Pass couple_id to webhook
                  metadata: {
                        couple_id: profile.couple_id,
                        user_id: user.id,
                  },
            })

            return new Response(JSON.stringify({ url: session.url }), {
                  headers: { ...corsHeaders, "Content-Type": "application/json" },
                  status: 200,
            })
      } catch (error) {
            return new Response(JSON.stringify({ error: error.message }), {
                  headers: { ...corsHeaders, "Content-Type": "application/json" },
                  status: 400,
            })
      }
})
