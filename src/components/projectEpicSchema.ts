import { z } from "zod";

export const epicSchema = z.object({
  id: z.string().min(1), projectId: z.string(), key: z.string(), title: z.string(),
  summary: z.string(), criteria: z.array(z.string()),
});
export type Epic = z.infer<typeof epicSchema>;
