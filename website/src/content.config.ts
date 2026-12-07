import { defineCollection, z } from 'astro:content';
import { file, glob } from 'astro/loaders';

// One category of a BJCP scoresheet: points out of the category maximum and a comment.
const tastingScore = (max: number) => z.object({
  score: z.number().min(0).max(max),
  notes: z.string().optional().default(''),
});

const recipeDate = z.union([z.string(), z.date().transform(d => d.toISOString().split('T')[0])]);

const recipes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: '../recipes' }),
  schema: z.object({
    name: z.string(),
    style: z.string(),
    batch_size_liters: z.number(),
    brew_date: z.union([z.string(), z.date().transform(d => d.toISOString().split('T')[0])]).default(''),
    bottle_date: z.union([z.string(), z.date().transform(d => d.toISOString().split('T')[0])]).optional().default(''),
    // Date the last of the batch was drunk or given away.
    finished_date: z.union([z.string(), z.date().transform(d => d.toISOString().split('T')[0])]).optional().default(''),
    // Bottles filled and their size. With bottles the recipe page shows the cost per bottle.
    bottles: z.number().int().positive().nullish(),
    bottle_size_ml: z.number().positive().nullish(),
    status: z.enum(['planned', 'fermenting', 'conditioning', 'ready', 'archived']),
    og: z.number().nullable(),
    fg: z.number().nullable(),
    abv: z.number().nullable(),
    ibu: z.number().nullable(),
    srm: z.number().nullable(),
    fermentation: z.object({
      temp_celsius: z.number().nullable(),
      room_temp_celsius: z.number().optional(),
      duration_days: z.number().nullable(),
    }).optional(),
    packaging: z.object({
      dry_hop_date: recipeDate.optional(),
      cold_crash: z.object({
        planned_start_date: recipeDate.optional(),
        duration_days: z.number().int().positive().optional(),
        temp_celsius: z.number().nullish(),
      }).optional(),
      planned_bottle_date: recipeDate.optional(),
      priming: z.object({
        target_co2_volumes: z.number().positive(),
        reference_temp_celsius: z.number().optional(),
        warmest_beer_temp_celsius: z.number().nullish(),
        bottled_liters: z.number().positive().nullish(),
        sugar_g: z.number().nonnegative().nullish(),
      }).optional(),
    }).optional(),
    ingredients: z.object({
      malts: z.array(z.object({
        name: z.string(),
        weight_kg: z.number(),
        lovibond: z.number().optional(),
        ppg: z.number().nonnegative().optional(),
        diastatic_power_lintner: z.number().nonnegative().optional(),
      })),
      hops: z.array(z.object({
        name: z.string(),
        weight_g: z.number(),
        time_min: z.number(),
        use: z.string(),
        alpha_acid_pct: z.number().optional(),
        ibu: z.number().nonnegative().nullish(),
      })),
      yeast: z.object({ name: z.string(), amount: z.string() }),
      other: z.array(z.any()).optional().default([]),
    }),
    process: z.object({
      mash_temp_celsius: z.number().nullable(),
      mash_duration_min: z.number().nullable(),
      strike_water_liters: z.number().nullable(),
      strike_water_temp_celsius: z.number().nullable(),
      sparge_water_liters: z.number().nullable(),
      sparge_water_temp_celsius: z.number().nullable(),
      boil_duration_min: z.number(),
      preboil_volume_liters: z.number().nullable(),
    }).optional(),
    brew_day: z.object({
      targets: z.object({ og: z.number(), fg: z.number(), abv: z.number() }).optional(),
      brewers_friend: z.object({
        srm: z.number().nonnegative(),
        fermentation: z.object({ og: z.number(), fg: z.number(), abv: z.number() }).optional(),
      }).optional(),
      preboil_gravity: z.number(),
      postboil_volume_liters: z.number().positive(),
      mash_temp_range: z.tuple([z.number(), z.number()]).optional(),
      mash_ph_range: z.tuple([z.number(), z.number()]),
      mash_check_min: z.number().int().positive().optional(),
      mash_out: z.object({
        temp_celsius: z.number(),
        duration_min: z.number().int().positive(),
      }).optional(),
      no_sparge: z.object({
        water_liters: z.number().positive(),
        strike_temp_celsius: z.number(),
        calcium_chloride_dihydrate_g: z.number().nonnegative(),
        gypsum_g: z.number().nonnegative(),
        baking_soda_g: z.number().nonnegative().optional(),
        kettle_calcium_chloride_dihydrate_g: z.number().nonnegative().optional(),
        source_water: z.object({
          calcium_ppm: z.number().nonnegative(),
          chloride_ppm: z.number().nonnegative(),
          sulfate_ppm: z.number().nonnegative(),
          sodium_ppm: z.number().nonnegative().optional(),
        }),
        low_ph_baking_soda_step_g: z.number().positive().optional(),
      }).optional(),
      fermentation_temp_range: z.tuple([z.number(), z.number()]),
      fermentation_start_temp_celsius: z.number().optional(),
      whirlpool_temp_range: z.tuple([z.number(), z.number()]).optional(),
      dry_hop_days: z.number().int().positive().optional(),
    }).optional(),
    cost: z.object({
      total_krw: z.number().nonnegative().nullable(),
      breakdown: z.array(z.object({ item: z.string(), cost_krw: z.number().nonnegative() })),
    }).refine(
      (cost) => cost.total_krw === null || cost.breakdown.reduce((sum, entry) => sum + entry.cost_krw, 0) <= cost.total_krw,
      { message: 'cost.breakdown adds up to more than cost.total_krw', path: ['breakdown'] },
    ).optional(),
    gravity_readings: z.array(z.object({
      day: z.number(),
      date: z.union([z.string(), z.date().transform(d => d.toISOString().split('T')[0])]),
      sg: z.number(),
      note: z.string().optional(),
    })).optional().default([]),
    tasting_notes: z.string().optional().default(''),
    // Tastings scored like a BJCP scoresheet. The 50-point total is the sum of the five categories.
    tastings: z.array(z.object({
      date: z.union([z.string(), z.date().transform(d => d.toISOString().split('T')[0])]),
      // Who tasted, when someone other than the brewer left the record.
      taster: z.string().optional(),
      // Time since packaging or other aging, written freely (e.g. "병입 후 3주").
      aging: z.string().optional(),
      aroma: tastingScore(12),
      appearance: tastingScore(3),
      flavor: tastingScore(20),
      mouthfeel: tastingScore(5),
      overall: tastingScore(10),
    })).optional().default([]),
    brew_notes: z.string().optional().default(''),
    collaborators: z.array(z.object({
      handle: z.string(),
      url: z.string().optional(),
    })).optional().default([]),
    collaborator_group: z.string().optional(),
    card_photo_position: z.string().optional(),
    source_url: z.string().optional(),
    source_label: z.string().optional(),
    photos: z.array(z.string()).optional().default([]),
    // Card and map image; recipe pages keep showing `photos`.
    thumbnail: z.string().optional(),
    show_body: z.boolean().optional().default(false),
    body_position: z.enum(['top', 'bottom']).optional().default('top'),
    tags: z.array(z.string()),
  }),
});

// Ingredients on hand, from inventory.yaml at the repository root. Each section (hops, yeasts, malts)
// becomes one entry, checked against the inventory schema in src/utils/inventory.ts.
const inventory = defineCollection({
  loader: file('../inventory.yaml'),
});

// Sale units and prices of the homebrew shop, from shop-catalog.yaml at the repository root. Each
// section (shop, products) becomes one entry, checked against the catalog schema in src/utils/shopping.ts.
const shopCatalog = defineCollection({
  loader: file('../shop-catalog.yaml'),
});

export const collections = { recipes, inventory, shopCatalog };
