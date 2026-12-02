import { Inject, Injectable } from '@nestjs/common';
import envConfig from '../../shared/config.ts';
import { CACHE_PROVIDER } from '../../shared/infrastructure/cache/cache.interface.ts';
import type { CacheProvider } from '../../shared/infrastructure/cache/cache.interface.ts';
import { TooManyRequestsException } from './auth.error.ts';

const LOGIN_THROTTLE_PREFIX = 'throttle:login';
const OTP_REQUEST_THROTTLE_PREFIX = 'throttle:otp-request';

@Injectable()
export class AuthThrottleService {
  constructor(@Inject(CACHE_PROVIDER) private readonly cacheProvider: CacheProvider) {}

  /**
   * Progressive delay on failed logins, keyed on both email and IP so neither can be
   * varied to escape it.
   *
   * Deliberately a delay and not a lockout (FR-057a): locking would let a stranger shut
   * someone out just by spamming wrong passwords at their address. The delay is capped,
   * and the first few failures are free so a typo costs nothing (SC-018).
   */
  async delayOnFailedLogin(email: string, ip: string): Promise<void> {
    const window = envConfig.LOGIN_THROTTLE_WINDOW_SECONDS;
    const [byEmail, byIp] = await Promise.all([
      this.cacheProvider.IncrementWithExpiry(LOGIN_THROTTLE_PREFIX, `email:${email}`, window),
      this.cacheProvider.IncrementWithExpiry(LOGIN_THROTTLE_PREFIX, `ip:${ip}`, window),
    ]);

    const attempts = Math.max(byEmail, byIp);
    const over = attempts - envConfig.LOGIN_THROTTLE_FREE_ATTEMPTS;
    if (over <= 0) {
      return;
    }

    // Exponential but capped: enough to make exhaustion impractical, not enough to tie
    // up a worker.
    const delay = Math.min(2 ** (over - 1) * 100, envConfig.LOGIN_THROTTLE_MAX_DELAY_MS);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  /**
   * Clears the per-email counter after a successful login so an earlier typo does not
   * penalise the new session.
   *
   * Deliberately leaves the per-IP counter alone. Clearing it would enable the very
   * attack that counter exists for: spray one common password across many victim
   * addresses (each stays below its own threshold), then log into your own account to
   * wipe the IP counter, and repeat.
   */
  async clearLoginFailures(email: string): Promise<void> {
    await this.cacheProvider.RemoveStates(LOGIN_THROTTLE_PREFIX, [`email:${email}`]);
  }

  /**
   * Rate-limits OTP requests by email and by IP. Without it the forgot-password flow is
   * a way to spam someone else's mailbox: anyone can type any address (FR-058).
   */
  async assertOtpRequestAllowed(email: string, ip: string): Promise<void> {
    const window = envConfig.OTP_REQUEST_WINDOW_SECONDS;
    const [byEmail, byIp] = await Promise.all([
      this.cacheProvider.IncrementWithExpiry(OTP_REQUEST_THROTTLE_PREFIX, `email:${email}`, window),
      this.cacheProvider.IncrementWithExpiry(OTP_REQUEST_THROTTLE_PREFIX, `ip:${ip}`, window),
    ]);

    // Two different thresholds, not one shared value; see the config comment.
    if (byEmail > envConfig.OTP_REQUEST_MAX_PER_EMAIL || byIp > envConfig.OTP_REQUEST_MAX_PER_IP) {
      // The body reveals nothing further about the account (FR-059).
      throw TooManyRequestsException;
    }
  }
}
