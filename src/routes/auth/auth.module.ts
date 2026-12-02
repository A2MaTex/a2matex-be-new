import { Module } from '@nestjs/common';
import { AuthThrottleService } from './auth-throttle.service.ts';
import { AuthController } from './auth.controller.ts';
import { AuthRepository } from './auth.repo.ts';
import { AuthService } from './auth.service.ts';
import { GithubOauthClient } from './oauth/github-oauth.client.ts';
import { GoogleOauthClient } from './oauth/google-oauth.client.ts';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthRepository,
    AuthThrottleService,
    GoogleOauthClient,
    GithubOauthClient,
  ],
  exports: [AuthRepository],
})
export class AuthModule {}
