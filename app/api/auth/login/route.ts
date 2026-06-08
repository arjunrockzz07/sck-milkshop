import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { setSession } from "@/lib/auth";
import { cookies } from "next/headers";

// In-memory rate limiter keyed by IP + username
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function getClientIp(req: Request): string {
  // x-forwarded-for can be "client, proxy1, proxy2" — take the first (real client)
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count++;
  return entry.count > MAX_ATTEMPTS;
}

export async function POST(req: Request) {
  const { username, password } = await req.json();
  const ip = getClientIp(req);
  const rateLimitKey = `${ip}:${username || "empty"}`;

  if (isRateLimited(rateLimitKey)) {
    return NextResponse.json(
      { error: "Too many login attempts. Try again in 15 minutes." },
      { status: 429 }
    );
  }

  const admin = await prisma.admin.findUnique({ where: { username } });
  if (!admin) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });

  const valid = await bcrypt.compare(password, admin.password);
  if (!valid) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });

  // Clear rate limit on successful login
  attempts.delete(rateLimitKey);

  await setSession(admin.id);

  // Clean up old-format cookies if they exist
  const cookieStore = await cookies();
  if (cookieStore.get("admin_session")) cookieStore.delete("admin_session");
  if (cookieStore.get("admin_user_id")) cookieStore.delete("admin_user_id");

  return NextResponse.json({ success: true, role: admin.role });
}
