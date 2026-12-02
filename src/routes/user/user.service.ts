import { Inject, Injectable } from '@nestjs/common';
import { UserStatus } from '../../shared/constants/auth.constant.ts';
import { RoleName } from '../../shared/constants/role.constant.ts';
import { SUCCESS_RESPONSE } from '../../shared/models/response.model.ts';
import { SharedRoleRepository } from '../../shared/repositories/shared-role.repo.ts';
import { SharedUserRepository } from '../../shared/repositories/shared-user.repo.ts';
import { HashingService } from '../../shared/services/hashing.service.ts';
import { TransactionService } from '../../shared/services/transaction.service.ts';
import { getPagination } from '../../shared/utils/pagination.ts';
import { isUniqueConstraintPrismaError } from '../../shared/utils/prisma.ts';
import { AuthRepository } from '../auth/auth.repo.ts';
import {
  CannotDemoteSelfException,
  CannotRevokeSelfException,
  EmailAlreadyExistsException,
  LastAdminException,
  RoleNotFoundException,
  UserNotFoundException,
  UsernameAlreadyExistsException,
} from './user.error.ts';
import {
  CreateUserInputType,
  GetUserListInputType,
  ResetUserPasswordInputType,
  UpdateUserRoleInputType,
  UpdateUserStatusInputType,
} from './user.model.ts';
import { UserRepository } from './user.repo.ts';

type UserRow = Awaited<ReturnType<UserRepository['findById']>>;

@Injectable()
export class UserService {
  constructor(
    @Inject(UserRepository) private readonly userRepository: UserRepository,
    @Inject(AuthRepository) private readonly authRepository: AuthRepository,
    @Inject(SharedRoleRepository) private readonly sharedRoleRepository: SharedRoleRepository,
    @Inject(SharedUserRepository) private readonly sharedUserRepository: SharedUserRepository,
    @Inject(HashingService) private readonly hashingService: HashingService,
    @Inject(TransactionService) private readonly transactionService: TransactionService,
  ) {}

  /**
   * The only door through which a person enters the system (FR-001). Sends no email;
   * the admin passes the temporary password on themselves (FR-005).
   */
  async create(organizationId: string, body: CreateUserInputType) {
    const conflicts = await this.userRepository.findConflicts(
      organizationId,
      body.email,
      body.username,
    );
    if (conflicts.emailTaken) {
      throw EmailAlreadyExistsException;
    }
    if (conflicts.usernameTaken) {
      throw UsernameAlreadyExistsException;
    }

    const [roleId, hashedPassword] = await Promise.all([
      this.sharedRoleRepository.getTesterRoleId(),
      this.hashingService.hash(body.password),
    ]);

    try {
      const user = await this.userRepository.createUserWithRole({
        organizationId,
        email: body.email,
        username: body.username,
        fullName: body.fullName,
        hashedPassword,
        roleId,
      });

      return { id: user.id };
    } catch (error) {
      // The check above cannot stop two concurrent requests; only the unique index can.
      // Map the raw violation back to the message that names the clashing field.
      if (isUniqueConstraintPrismaError(error)) {
        const recheck = await this.userRepository.findConflicts(
          organizationId,
          body.email,
          body.username,
        );
        throw recheck.usernameTaken && !recheck.emailTaken
          ? UsernameAlreadyExistsException
          : EmailAlreadyExistsException;
      }
      throw error;
    }
  }

  async getList(organizationId: string, query: GetUserListInputType) {
    const pagination = getPagination(query);
    const { rows, totalItems } = await this.userRepository.list(
      organizationId,
      { status: query.status, search: query.search },
      { skip: pagination.skip, take: pagination.take },
    );

    return {
      data: rows.map((row) => this.toListItem(row)),
      page: pagination.page,
      limit: pagination.limit,
      totalItems,
      totalPages: Math.ceil(totalItems / pagination.limit),
    };
  }

  async getDetail(organizationId: string, userId: string) {
    const user = await this.requireUser(organizationId, userId);
    const providers = await this.userRepository.listLinkedProviders(userId);

    return {
      ...this.toListItem(user),
      linkedProviders: providers.map(({ provider }) => provider),
      updatedAt: user.updatedAt,
    };
  }

  /**
   * Revoking must do all of it at once: flip the status, drop every refresh token, kill
   * the session, destroy pending OTPs. Miss any one and the revoked person keeps a way
   * back in (FR-031, FR-055).
   */
  async updateStatus(
    organizationId: string,
    userId: string,
    actingAdminId: string,
    body: UpdateUserStatusInputType,
  ) {
    const user = await this.requireUser(organizationId, userId);

    if (body.status === UserStatus.BANNED) {
      if (userId === actingAdminId) {
        throw CannotRevokeSelfException;
      }
      await this.assertNotLastActiveAdmin(organizationId, user, userId);
    }

    await this.transactionService.runInTransaction(async () => {
      await this.userRepository.updateStatus(userId, body.status);

      if (body.status === UserStatus.BANNED) {
        await this.sharedUserRepository.invalidateAllSessions(userId);
        await this.authRepository.deleteVerificationCodesForEmail(
          organizationId,
          user.email.toLowerCase(),
        );
      }
    });

    return SUCCESS_RESPONSE;
  }

  /** Replaces the role; it never adds one (FR-050). */
  async updateRole(
    organizationId: string,
    userId: string,
    actingAdminId: string,
    body: UpdateUserRoleInputType,
  ) {
    const user = await this.requireUser(organizationId, userId);

    if (body.roleName !== RoleName.Admin) {
      if (userId === actingAdminId) {
        throw CannotDemoteSelfException;
      }
      await this.assertNotLastActiveAdmin(organizationId, user, userId);
    }

    const role = await this.userRepository.findRoleByName(body.roleName);
    if (!role) {
      throw RoleNotFoundException;
    }

    // Must be transactional: `replaceRole` deletes every role before inserting. Failing
    // in between leaves the account with none — login is refused, the guard 403s, and
    // there is no self-service way back.
    await this.transactionService.runInTransaction(async () => {
      await this.userRepository.replaceRole(userId, role.id);
    });

    // No cache invalidation here: the cache is keyed by role, not by user, and the guard
    // re-reads the account's roles each request — so the new role applies immediately
    // (FR-038).
    return SUCCESS_RESPONSE;
  }

  /** An admin reset kills every session; this is how an account is reclaimed (FR-053). */
  async resetPassword(organizationId: string, userId: string, body: ResetUserPasswordInputType) {
    const user = await this.requireUser(organizationId, userId);
    const hashedPassword = await this.hashingService.hash(body.password);

    await this.transactionService.runInTransaction(async () => {
      await this.userRepository.updatePassword(userId, hashedPassword);
      await this.authRepository.deleteVerificationCodesForEmail(
        organizationId,
        user.email.toLowerCase(),
      );
      await this.sharedUserRepository.invalidateAllSessions(userId);
    });

    return SUCCESS_RESPONSE;
  }

  private async requireUser(organizationId: string, userId: string) {
    const user = await this.userRepository.findById(organizationId, userId);
    if (!user) {
      throw UserNotFoundException;
    }
    return user;
  }

  /**
   * Blocks anything that would leave the organization without an admin. Only checked
   * when the target actually is one; demoting a tester is irrelevant.
   */
  private async assertNotLastActiveAdmin(
    organizationId: string,
    user: NonNullable<UserRow>,
    userId: string,
  ) {
    const isAdmin = user.userRoles.some(({ role }) => role.name === RoleName.Admin);
    if (!isAdmin) {
      return;
    }

    const others = await this.userRepository.countOtherActiveAdmins(organizationId, userId);
    if (others === 0) {
      throw LastAdminException;
    }
  }

  private toListItem(user: NonNullable<UserRow>) {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.profile?.fullName ?? null,
      role: user.userRoles[0]?.role.name ?? null,
      status: user.status,
      createdAt: user.createdAt,
    };
  }
}
