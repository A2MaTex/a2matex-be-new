import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Ip,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { AuthCookieName, OAuthProvider } from '../../shared/constants/auth.constant.ts';
import { ActiveUser } from '../../shared/decorators/active-user.decorator.ts';
import type { AccessTokenPayload } from '../../shared/types/jwt.type.ts';
import { IsPublic } from '../../shared/decorators/auth.decorator.ts';
import { UserAgent } from '../../shared/decorators/user-agent.decorator.ts';
import { MessageResDTO } from '../../shared/dtos/response.dto.ts';
import {
  clearAuthCookies,
  getRequestCookie,
  setAuthCookies,
} from '../../shared/utils/auth-cookie.ts';
import { MissingRefreshTokenException } from './auth.error.ts';
import {
  ChangePasswordInputDTO,
  ForgotPasswordInputDTO,
  LoginInputDTO,
  LoginOutputDTO,
  RefreshTokenInputDTO,
  RefreshTokenOutputDTO,
  SendOTPInputDTO,
  SocialLoginInputDTO,
} from './auth.dto.ts';
import { AuthService } from './auth.service.ts';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('login')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ type: LoginOutputDTO })
  async login(
    @Body() body: LoginInputDTO,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const tokens = await this.authService.login({ ...body, userAgent, ip });
    setAuthCookies(response, tokens);

    return tokens;
  }

  @Post('google')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ type: LoginOutputDTO })
  async loginWithGoogle(
    @Body() body: SocialLoginInputDTO,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const tokens = await this.authService.socialLogin(OAuthProvider.GOOGLE, {
      ...body,
      userAgent,
      ip,
    });
    setAuthCookies(response, tokens);

    return tokens;
  }

  @Post('github')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ type: LoginOutputDTO })
  async loginWithGithub(
    @Body() body: SocialLoginInputDTO,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const tokens = await this.authService.socialLogin(OAuthProvider.GITHUB, {
      ...body,
      userAgent,
      ip,
    });
    setAuthCookies(response, tokens);

    return tokens;
  }

  @Post('refresh-token')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ type: RefreshTokenOutputDTO })
  async refreshToken(
    @Body() body: RefreshTokenInputDTO,
    @Req() request: Request,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = this.resolveRefreshToken(body.refreshToken, request);
    const tokens = await this.authService.refreshToken({ refreshToken, userAgent, ip });
    setAuthCookies(response, tokens);

    return tokens;
  }

  @Post('otp')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ type: MessageResDTO })
  sendOTP(@Body() body: SendOTPInputDTO, @Ip() ip: string) {
    return this.authService.sendOTP({ ...body, ip });
  }

  @Post('forgot-password')
  @IsPublic()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ type: MessageResDTO })
  forgotPassword(@Body() body: ForgotPasswordInputDTO) {
    return this.authService.forgotPassword(body);
  }

  @Post('logout')
  @ApiBearerAuth('access-token')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ type: MessageResDTO })
  async logout(
    @ActiveUser() user: AccessTokenPayload,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Identity comes from the caller's own access token. No refresh token is accepted
    // here: trusting one would let anyone holding someone else's old token force them out.
    const result = await this.authService.logout({
      userId: user.userId,
      deviceId: user.deviceId,
    });
    clearAuthCookies(response);

    return result;
  }

  @Put('password')
  @ApiBearerAuth('access-token')
  @ZodResponse({ type: MessageResDTO })
  changePassword(@ActiveUser('userId') userId: string, @Body() body: ChangePasswordInputDTO) {
    return this.authService.changePassword(userId, body);
  }

  private resolveRefreshToken(bodyToken: string | undefined, request: Request): string {
    const refreshToken = bodyToken ?? getRequestCookie(request, AuthCookieName.RefreshToken);
    if (!refreshToken) {
      throw MissingRefreshTokenException;
    }

    return refreshToken;
  }
}
