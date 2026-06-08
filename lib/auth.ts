import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";

const SESSION_COOKIE = "admin_token";
const SECRET = new TextEncoder().encode(
  process.env.SESSION_SECRET || "sck-milk-default-secret-change-in-prod"
);
const TOKEN_MAX_AGE = 86400 * 7; // 7 days

/**
 * Create a signed JWT containing the user ID and set it as an httpOnly cookie.
 */
export async function setSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_MAX_AGE}s`)
    .sign(SECRET);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: TOKEN_MAX_AGE,
  });
}

/**
 * Verify the JWT and return the user ID, or null if invalid/expired.
 */
async function verifyToken(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return (payload.sub as string) || null;
  } catch {
    return null;
  }
}

export async function getCurrentUser() {
  const userId = await verifyToken();
  if (!userId) return null;

  const user = await prisma.admin.findUnique({
    where: { id: userId },
    include: { branch: true },
  });
  return user;
}

/**
 * Check if the current user has access to a specific branch.
 */
export async function authorizeForBranch(branchId: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.role === "admin") return user;
  if (user.branchId && user.branchId === branchId) return user;
  return null;
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
