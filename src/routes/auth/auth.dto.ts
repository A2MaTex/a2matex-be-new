import { createZodDto } from 'nestjs-zod';
import {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  LoginOutput,
  LogoutInput,
  RefreshTokenInput,
  RefreshTokenOutput,
  SendOTPInput,
  SocialLoginInput,
} from './auth.model.ts';

export class LoginInputDTO extends createZodDto(LoginInput) {}

export class LoginOutputDTO extends createZodDto(LoginOutput) {}

export class SocialLoginInputDTO extends createZodDto(SocialLoginInput) {}

export class RefreshTokenInputDTO extends createZodDto(RefreshTokenInput) {}

export class RefreshTokenOutputDTO extends createZodDto(RefreshTokenOutput) {}

export class LogoutInputDTO extends createZodDto(LogoutInput) {}

export class SendOTPInputDTO extends createZodDto(SendOTPInput) {}

export class ForgotPasswordInputDTO extends createZodDto(ForgotPasswordInput) {}

export class ChangePasswordInputDTO extends createZodDto(ChangePasswordInput) {}
