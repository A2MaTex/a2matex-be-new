import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { OrganizationStatus } from '../constants/auth.constant.ts';
import { PrismaService } from '../services/prisma.service.ts';

@Injectable()
export class SharedOrganizationRepository {
  constructor(@Inject(PrismaService) private readonly prismaService: PrismaService) {}

  private get prisma() {
    return this.prismaService.getClient();
  }

  /**
   * The organization that public sign-in flows anchor to.
   *
   * Sign-in has no authenticated user to read it from, and the spec deliberately does not
   * build org selection (FR-046). So while exactly one organization is active it is
   * inferred here, asking the user for nothing.
   *
   * More than one throws rather than picking the first: database return order is
   * undefined, so the same person could land in different organizations on two logins —
   * a failure almost invisible in logs. This is the boundary condition of having the data
   * layer ready for many tenants while the routing layer is not (FR-046a).
   */
  async getSingleActiveOrganizationId(): Promise<string> {
    // Deliberately not memoised. Caching would run the "exactly one active" check once
    // per process lifetime, so activating a second org or disabling the current one would
    // go unnoticed until a restart. This is one indexed query on a tiny table.
    const organizations = await this.prisma.organization.findMany({
      where: { status: OrganizationStatus.ACTIVE, deletedAt: null },
      select: { id: true },
      // Two rows is enough to tell "exactly one" from "more than one".
      take: 2,
    });

    if (organizations.length === 0) {
      throw new ServiceUnavailableException('Error.NoActiveOrganization');
    }

    if (organizations.length > 1) {
      throw new ServiceUnavailableException('Error.AmbiguousOrganization');
    }

    return organizations[0].id;
  }
}
