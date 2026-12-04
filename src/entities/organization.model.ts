import { z } from 'zod';
import { OrganizationStatus } from '../shared/constants/auth.constant.ts';
import { Base } from './base.model.ts';

export const Organization = Base.extend({
  name: z.string().min(1).max(255),
  // Stable identifier for the future org-selection mechanism. Restricted here so it can
  // serve as a subdomain without further normalising.
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug may only contain lowercase letters, digits and hyphens',
    ),
  status: z.enum([OrganizationStatus.ACTIVE, OrganizationStatus.INACTIVE]),
});

export type OrganizationType = z.infer<typeof Organization>;
