import { Body, Controller, Get, Inject, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ActiveOrganization } from '../../shared/decorators/active-organization.decorator.ts';
import { ActiveUser } from '../../shared/decorators/active-user.decorator.ts';
import { MessageResDTO } from '../../shared/dtos/response.dto.ts';
import {
  CreateUserInputDTO,
  CreateUserOutputDTO,
  GetUserDetailOutputDTO,
  GetUserListInputDTO,
  GetUserListOutputDTO,
  ResetUserPasswordInputDTO,
  UpdateUserRoleInputDTO,
  UpdateUserStatusInputDTO,
  UserIdParamDTO,
} from './user.dto.ts';
import { UserService } from './user.service.ts';

/**
 * The `admin/users` prefix is what makes the permission module `ADMIN`: the seed script
 * takes the first path segment and never reads the directory name.
 *
 * Every route here is scoped to the acting admin's organization (FR-047).
 */
@ApiTags('Admin - User Management')
@ApiBearerAuth('access-token')
@Controller('admin/users')
export class UserController {
  constructor(@Inject(UserService) private readonly userService: UserService) {}

  @Post()
  @ZodResponse({ type: CreateUserOutputDTO })
  create(@ActiveOrganization() organizationId: string, @Body() body: CreateUserInputDTO) {
    return this.userService.create(organizationId, body);
  }

  @Get()
  @ZodResponse({ type: GetUserListOutputDTO })
  getList(@ActiveOrganization() organizationId: string, @Query() query: GetUserListInputDTO) {
    return this.userService.getList(organizationId, query);
  }

  @Get(':userId')
  @ZodResponse({ type: GetUserDetailOutputDTO })
  getDetail(@ActiveOrganization() organizationId: string, @Param() params: UserIdParamDTO) {
    return this.userService.getDetail(organizationId, params.userId);
  }

  @Put(':userId/status')
  @ZodResponse({ type: MessageResDTO })
  updateStatus(
    @ActiveOrganization() organizationId: string,
    @Param() params: UserIdParamDTO,
    @ActiveUser('userId') actingAdminId: string,
    @Body() body: UpdateUserStatusInputDTO,
  ) {
    return this.userService.updateStatus(organizationId, params.userId, actingAdminId, body);
  }

  @Put(':userId/role')
  @ZodResponse({ type: MessageResDTO })
  updateRole(
    @ActiveOrganization() organizationId: string,
    @Param() params: UserIdParamDTO,
    @ActiveUser('userId') actingAdminId: string,
    @Body() body: UpdateUserRoleInputDTO,
  ) {
    return this.userService.updateRole(organizationId, params.userId, actingAdminId, body);
  }

  @Put(':userId/password')
  @ZodResponse({ type: MessageResDTO })
  resetPassword(
    @ActiveOrganization() organizationId: string,
    @Param() params: UserIdParamDTO,
    @Body() body: ResetUserPasswordInputDTO,
  ) {
    return this.userService.resetPassword(organizationId, params.userId, body);
  }
}
