import { z } from 'zod';
import type { Look } from './agents';

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const lookSchema = z
  .object({
    hair: z.enum(['short', 'cap', 'long', 'bald', 'bun', 'pony', 'curly', 'bob', 'beanie']),
    hairColor: color,
    skin: color,
    shirt: color,
    pants: color,
    extras: z
      .object({
        glasses: z.literal(true).optional(),
        beard: z.literal(true).optional(),
        headset: z.literal(true).optional(),
        phones: color.optional(),
        tie: z.literal(true).optional(),
        jacket: z.literal(true).optional(),
        hoodie: z.literal(true).optional(),
        cap: color.optional(),
        beanie: color.optional(),
      })
      .strict(),
  })
  .strict() satisfies z.ZodType<Look>;
