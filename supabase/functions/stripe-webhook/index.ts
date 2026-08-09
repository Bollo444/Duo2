// File created: 2026-02-19T04:49:04-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Stripe Webhook Edge Function – Processes payment events and updates DB.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import Stripe from "https://esm.sh/stripe@12.0.0?target=deno"

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2022-11-15",
      httpClient: Stripe.createFetchHttpClient(),
})

const cryptoProvider = Stripe.createSubtleCryptoProvider()

serve(async (req) => {
      const signature = req.headers.get("stripe-signature")

      if (!signature) {
            return new Response("Missing signature", { status: 400 })
      }

      try {
            const body = await req.text()
            const endpointSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET")

            let event
            try {
                  event = await stripe.webhooks.constructEventAsync(
                        body,
                        signature,
                        endpointSecret!,
                        undefined,
                        cryptoProvider
                  )
            } catch (err) {
                  console.error(`Webhook signature verification failed: ${err.message}`)
                  return new Response(`Webhook Error: ${err.message}`, { status: 400 })
            }

            const supabaseAdmin = createClient(
                  Deno.env.get("SUPABASE_URL") ?? "",
                  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
            )

            console.log(`Processing event: ${event.type}`)

            if (event.type === "checkout.session.completed") {
                  const session = event.data.object
                  const couple_id = session.client_reference_id
                  const customer_id = session.customer

                  if (couple_id) {
                        const { error } = await supabaseAdmin
                              .from("couples")
                              .update({
                                    is_premium: true,
                                    stripe_customer_id: customer_id,
                                    stripe_subscription_id: session.subscription,
                                    premium_until: new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString(), // Roughly 1 month
                              })
                              .eq("id", couple_id)

                        if (error) throw error
                        console.log(`Couple ${couple_id} upgraded to Premium!`)
                  }
            }

            if (event.type === "customer.subscription.deleted") {
                  const subscription = event.data.object
                  const { error } = await supabaseAdmin
                        .from("couples")
                        .update({ is_premium: false })
                        .eq("stripe_subscription_id", subscription.id)

                  if (error) throw error
            }

            return new Response(JSON.stringify({ received: true }), {
                  headers: { "Content-Type": "application/json" },
                  status: 200,
            })
      } catch (error) {
            console.error(`Webhook handler failed: ${error.message}`)
            return new Response(JSON.stringify({ error: error.message }), {
                  headers: { "Content-Type": "application/json" },
                  status: 500,
            })
      }
})
