import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.ts';
import { UserController } from './user.controller.ts';
import { UserRepository } from './user.repo.ts';
import { UserService } from './user.service.ts';

@Module({
  // Revoking access and resetting a password both destroy pending OTPs, which lives in
  // AuthRepository.
  imports: [AuthModule],
  controllers: [UserController],
  providers: [UserService, UserRepository],
})
export class UserModule {}
