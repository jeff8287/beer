// Saves a tasting that a visitor sends from the BCD Project brewing log (github.com/jeff8287/beer) after
// checking its Cloudflare Turnstile token, so only people who pass the human check can add tastings.
// Visitors have no Supabase session, so the function runs without JWT verification (see ../../config.toml)
// and writes with the service role. Browsers cannot insert into beer_tastings directly.
//
// The checks and the saving are the guest submit handler shared by jeff8287's projects on this Supabase
// project (github.com/jeff8287/supabase-shared, README.md there), imported at a fixed commit.
//
// Deploy:  supabase functions deploy beer-tasting --project-ref vhpblcsonyygiyinjbzy --use-api
// Secret:  TURNSTILE_SECRET_KEY, the secret of the Turnstile widget "beer-tastings" (hostname jeff8287.github.io)

import { guestSubmitHandler } from 'https://raw.githubusercontent.com/jeff8287/supabase-shared/23e5a68cd56ba46b72908760eb5dc4e058e4dbd2/functions/guest-submit.ts';

Deno.serve(guestSubmitHandler({
  origins: ['https://jeff8287.github.io'],
  hostnames: ['jeff8287.github.io'],
  kinds: {
    // The tasting page (website/src/pages/taste) renders its Turnstile widget with this action.
    tasting: {
      table: 'beer_tastings',
      // Scores are out of 5 in steps of 0.1, and style_traits holds the recipe's two style traits (see
      // supabase/beer_tastings.sql).
      columns: [
        'recipe', 'tasted_on', 'taster', 'aging',
        'rating', 'rating_notes',
        'aroma', 'aroma_notes', 'appearance', 'appearance_notes', 'flavor', 'flavor_notes',
        'mouthfeel', 'mouthfeel_notes', 'style_traits',
      ],
      action: 'beer-tasting',
    },
  },
}));
