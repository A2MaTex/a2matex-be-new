import { createZodDto } from 'nestjs-zod';
import {
  CreateUserInput,
  CreateUserOutput,
  GetUserDetailOutput,
  GetUserListInput,
  GetUserListOutput,
  ResetUserPasswordInput,
  UpdateUserRoleInput,
  UpdateUserStatusInput,
  UserIdParam,
} from './user.model.ts';

export class CreateUserInputDTO extends createZodDto(CreateUserInput) {}

export class CreateUserOutputDTO extends createZodDto(CreateUserOutput) {}

export class UserIdParamDTO extends createZodDto(UserIdParam) {}

export class GetUserListInputDTO extends createZodDto(GetUserListInput) {}

export class GetUserListOutputDTO extends createZodDto(GetUserListOutput) {}

export class GetUserDetailOutputDTO extends createZodDto(GetUserDetailOutput) {}

export class UpdateUserStatusInputDTO extends createZodDto(UpdateUserStatusInput) {}

export class UpdateUserRoleInputDTO extends createZodDto(UpdateUserRoleInput) {}

export class ResetUserPasswordInputDTO extends createZodDto(ResetUserPasswordInput) {}
