/**
 * Host half of dsh-find-in-conversation.
 *
 * This plugin is intentionally client-only: the find bar, search index, and
 * highlights all live in the browser module. The Host row validates Config and
 * syncs its volatile fields to the browser face.
 */
import z from '@deepseek-ai/schemastery';

export const name = 'dsh-find-in-conversation';

export const Config = z.object({
  maxMatches: z.natural().min(1).max(50_000).default(5000).volatile(),
});

export function apply() {}
