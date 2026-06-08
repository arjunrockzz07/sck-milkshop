import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import bcrypt from "bcryptjs";

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const users = await prisma.admin.findMany({
    include: { branch: true },
    orderBy: { username: "asc" },
  });

  // Don't send passwords
  const safe = users.map(({ password, ...u }) => u);
  return NextResponse.json(safe);
}

export async function POST(req: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return NextResponse.json({ error: "Only admin can create users" }, { status: 401 });
  }

  const { username, password, name, role, branchId } = await req.json();

  if (!username || !password) {
    return NextResponse.json({ error: "Username and password required" }, { status: 400 });
  }

  const existing = await prisma.admin.findUnique({ where: { username } });
  if (existing) {
    return NextResponse.json({ error: "Username already exists" }, { status: 400 });
  }

  const hashed = await bcrypt.hash(password, 10);
  const user = await prisma.admin.create({
    data: {
      username,
      password: hashed,
      name: name || username,
      role: role || "user",
      branchId: branchId || null,
    },
    include: { branch: true },
  });

  const { password: _, ...safe } = user;
  return NextResponse.json(safe);
}

export async function PATCH(req: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return NextResponse.json({ error: "Only admin can edit users" }, { status: 401 });
  }

  const { id, name, role, branchId, password } = await req.json();

  if (!id) {
    return NextResponse.json({ error: "User ID required" }, { status: 400 });
  }

  if (id === currentUser.id && role && role !== currentUser.role) {
    return NextResponse.json({ error: "Cannot change your own role" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (name !== undefined) data.name = name;
  if (role !== undefined) data.role = role;
  if (branchId !== undefined) data.branchId = role === "admin" ? null : (branchId || null);
  if (password) data.password = await bcrypt.hash(password, 10);

  const user = await prisma.admin.update({
    where: { id },
    data,
    include: { branch: true },
  });

  const { password: _, ...safe } = user;
  return NextResponse.json(safe);
}

export async function DELETE(req: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await req.json();
  if (id === currentUser.id) {
    return NextResponse.json({ error: "Cannot delete yourself" }, { status: 400 });
  }

  await prisma.admin.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
