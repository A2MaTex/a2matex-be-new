import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CatchEverythingFilter } from './shared/filters/catch-everything.filter.js';
import { HttpExceptionFilter } from './shared/filters/http-exception.filter.js';
import { AuthenticationGuard } from './shared/guards/authentication.guard.js';
import { CustomZodSerializerInterceptor } from './shared/interceptors/custom-zod.interceptor.js';
import { RequestLoggingMiddleware } from './shared/middlewares/request-logging.middleware.ts';
import { TransformInterceptor } from './shared/interceptors/transform.interceptor.js';
import CustomZodValidationPipe from './shared/pipes/custom-zod-validation.pipe.js';
import { SharedModule } from './shared/shared.module.js';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './routes/auth/auth.module.ts';
import { UserModule } from './routes/user/user.module.ts';

@Module({
  imports: [
    SharedModule,
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // Feature 001 — invite-only authentication.
    AuthModule,
    UserModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    RequestLoggingMiddleware,
    AuthenticationGuard,
    // Guards run before controllers and decide whether the request can reach the API handler.
    {
      provide: APP_GUARD,
      useExisting: AuthenticationGuard,
    },
    // Pipes validate and transform incoming request data before it reaches controller methods.
    {
      provide: APP_PIPE,
      useClass: CustomZodValidationPipe,
    },
    // Interceptors wrap handler execution for serialization and response shaping.
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: CustomZodSerializerInterceptor,
    },
    // Filters convert thrown errors into consistent HTTP responses.
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_FILTER,
      useClass: CatchEverythingFilter,
    },
  ],
})
export class AppModule {}
