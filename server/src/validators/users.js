import { z } from 'zod';
import { USERNAME_RE } from './common.js';

export const usernameParam = z.object({
  username: z.string().regex(USERNAME_RE, 'validation.username.invalid'),
});

export const userSearchQuery = z.object({
  q: z
    .string({ error: 'validation.userSearch.required' })
    .trim()
    .min(2, 'validation.userSearch.min')
    .max(30, 'validation.userSearch.max')
    .regex(/^[a-zA-Z0-9_]+$/, 'validation.userSearch.chars'),
});

export const friendRequestBody = z.strictObject({
  username: z.string({ error: 'validation.friend.required' }).trim().regex(USERNAME_RE, 'validation.username.invalid'),
});

export const requestIdParam = z.object({
  id: z
    .string()
    .regex(/^\d{1,10}$/, 'validation.request')
    .transform(Number)
    .refine((n) => n > 0 && n <= 4294967295, 'validation.request'),
});
