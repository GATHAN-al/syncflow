import { db } from '../prisma/db.js';
import { AppError } from '../utils/appError.js';
import { hashPassword, hashToken, verifyPassword } from '../utils/hash.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validator.js';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  provider: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthSessionResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

const PUBLIC_USER_SELECT = [
  'id',
  'name',
  'email',
  'avatarUrl',
  'provider',
  'createdAt',
  'updatedAt',
] as const;

export async function register(input: RegisterInput): Promise<AuthSessionResult> {
  const existing = await db.orm.public.User.select('id')
    .where({ email: input.email })
    .first();

  if (existing) {
    throw AppError.conflict('Email is already registered', 'EMAIL_ALREADY_EXISTS');
  }

  // Hash password outside the DB transaction so the connection is not held during CPU work
  const passwordHash = await hashPassword(input.password);

  const result = await db.transaction(async (tx) => {
    const user = await tx.orm.public.User.select(...PUBLIC_USER_SELECT).create({
      name: input.name,
      email: input.email,
      passwordHash,
      provider: 'local',
    });

    const refresh = signRefreshToken(user.id);
    await tx.orm.public.RefreshToken.create({
      tokenHash: hashToken(refresh.token),
      userId: user.id,
      expiresAt: refresh.expiresAt,
    });

    const accessToken = signAccessToken({ sub: user.id, email: user.email });
    return {
      user,
      accessToken,
      refreshToken: refresh.token,
    };
  });

  return result;
}

export async function login(input: LoginInput): Promise<AuthSessionResult> {
  const userWithSecret = await db.orm.public.User.where({ email: input.email }).first();

  if (!userWithSecret || !userWithSecret.passwordHash) {
    throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isValid = await verifyPassword(input.password, userWithSecret.passwordHash);
  if (!isValid) {
    throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const refresh = signRefreshToken(userWithSecret.id);
  await db.orm.public.RefreshToken.create({
    tokenHash: hashToken(refresh.token),
    userId: userWithSecret.id,
    expiresAt: refresh.expiresAt,
  });

  const accessToken = signAccessToken({
    sub: userWithSecret.id,
    email: userWithSecret.email,
  });

  const { passwordHash: _passwordHash, ...publicUser } = userWithSecret;
  return {
    user: publicUser,
    accessToken,
    refreshToken: refresh.token,
  };
}

export async function refreshSession(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw AppError.unauthorized('Refresh token cookie is missing', 'MISSING_REFRESH_TOKEN');
  }

  const payload = verifyRefreshToken(rawRefreshToken);
  const incomingHash = hashToken(rawRefreshToken);

  const storedToken = await db.orm.public.RefreshToken.where({ tokenHash: incomingHash }).first();
  if (!storedToken) {
    throw AppError.unauthorized('Refresh token is invalid or revoked', 'INVALID_REFRESH_TOKEN');
  }

  // Reuse / replay detection: if an already-revoked token is presented again,
  // revoke all active sessions for that user as a precaution.
  if (storedToken.revokedAt !== null) {
    await db.orm.public.RefreshToken.where((rt) => rt.userId.eq(storedToken.userId))
      .where((rt) => rt.revokedAt.isNull())
      .updateAll({ revokedAt: new Date() });

    throw AppError.unauthorized(
      'Refresh token reuse detected. Please log in again.',
      'REFRESH_TOKEN_REUSED'
    );
  }

  if (storedToken.expiresAt.getTime() <= Date.now()) {
    await db.orm.public.RefreshToken.where({ id: storedToken.id }).updateFirst({
      revokedAt: new Date(),
    });
    throw AppError.unauthorized('Refresh token has expired', 'REFRESH_TOKEN_EXPIRED');
  }

  if (storedToken.userId !== payload.sub) {
    throw AppError.unauthorized('Refresh token subject mismatch', 'INVALID_REFRESH_TOKEN');
  }

  const user = await db.orm.public.User.select(...PUBLIC_USER_SELECT)
    .where({ id: storedToken.userId })
    .first();

  if (!user) {
    throw AppError.unauthorized('User account no longer exists', 'USER_NOT_FOUND');
  }

  const nextRefresh = signRefreshToken(user.id);
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.orm.public.RefreshToken.where({ id: storedToken.id }).updateFirst({
      revokedAt: now,
    });
    await tx.orm.public.RefreshToken.create({
      tokenHash: hashToken(nextRefresh.token),
      userId: user.id,
      expiresAt: nextRefresh.expiresAt,
    });
  });

  const accessToken = signAccessToken({ sub: user.id, email: user.email });
  return {
    user,
    accessToken,
    refreshToken: nextRefresh.token,
  };
}

export async function logout(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }

  const tokenHash = hashToken(rawRefreshToken);
  await db.orm.public.RefreshToken.where({ tokenHash }).deleteFirst();
}

export async function getMe(userId: string): Promise<PublicUser> {
  const user = await db.orm.public.User.select(...PUBLIC_USER_SELECT)
    .where({ id: userId })
    .first();

  if (!user) {
    throw AppError.unauthorized('User account not found', 'USER_NOT_FOUND');
  }

  return user;
}
