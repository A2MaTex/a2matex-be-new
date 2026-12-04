export const UserStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  BANNED: 'BANNED',
} as const;

export type UserStatusType = (typeof UserStatus)[keyof typeof UserStatus];

export const RoleStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;

export const OrganizationStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;

export type OrganizationStatusType = (typeof OrganizationStatus)[keyof typeof OrganizationStatus];

export const REQUEST_USER_KEY = 'user';
export const REQUEST_ROLE_PERMISSIONS = 'role_permissions';
/// The signed-in user's organization, attached by AccessTokenGuard. Derived from the
/// account row, never carried in the access token: a token lives for minutes and would be
/// a stale copy, while FR-047 requires changes to apply on the next request.
export const REQUEST_ORGANIZATION_KEY = 'organization_id';

export const AuthCookieName = {
  AccessToken: 'access_token',
  RefreshToken: 'refresh_token',
} as const;

export const AuthType = {
  Bearer: 'Bearer',
  None: 'None',
  APIKey: 'ApiKey',
} as const;

export type AuthTypeType = (typeof AuthType)[keyof typeof AuthType];

export const ConditionGuard = {
  And: 'and',
  Or: 'or',
} as const;

export type ConditionGuardType = (typeof ConditionGuard)[keyof typeof ConditionGuard];

export const TypeOfVerificationCode = {
  REGISTER: 'REGISTER',
  FORGOT_PASSWORD: 'FORGOT_PASSWORD',
  LOGIN: 'LOGIN',
  DISABLE_2FA: 'DISABLE_2FA',
} as const;

export type TypeOfVerificationCodeType =
  (typeof TypeOfVerificationCode)[keyof typeof TypeOfVerificationCode];

export const OAuthProvider = {
  GOOGLE: 'GOOGLE',
  GITHUB: 'GITHUB',
} as const;

export type OAuthProviderType = (typeof OAuthProvider)[keyof typeof OAuthProvider];

export const EmailSubject = {
  REGISTER: 'Mã OTP đăng ký',
  FORGOT_PASSWORD: 'Mã OTP quên mật khẩu',
} as const;
