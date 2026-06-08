import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import bcrypt from "bcryptjs";

// Self-service profile update (username + password change)
export async function POST(req: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { currentPassword, newPassword, newUsername } = await req.json();

  if (!currentPassword) {
    return NextResponse.json({ error: "Current password required" }, { status: 400 });
  }

  const valid = await bcrypt.compare(currentPassword, currentUser.password);
  if (!valid) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
  }

  const data: Record<string, string> = {};

  // Username change
  if (newUsername && newUsername !== currentUser.username) {
    if (newUsername.length < 3) {
      return NextResponse.json({ error: "Username must be at least 3 characters" }, { status: 400 });
    }
    const existing = await prisma.admin.findUnique({ where: { username: newUsername } });
    if (existing) {
      return NextResponse.json({ error: "Username already taken" }, { status: 400 });
    }
    data.username = newUsername;
  }

  // Password change
  if (newPassword) {
    if (newPassword.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }
    data.password = await bcrypt.hash(newPassword, 10);
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  await prisma.admin.update({
    where: { id: currentUser.id },
    data,
  });

  return NextResponse.json({ success: true });
}
