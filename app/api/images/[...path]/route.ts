import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";

const MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const filePath = segments.join("/");

  // Security: validate extension and resolve path safely
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  if (!MIME_TYPES[ext]) return new NextResponse("Not found", { status: 404 });

  const allowedDir = path.resolve(process.cwd(), "public", "products");
  const fullPath = path.resolve(allowedDir, filePath);

  // Ensure resolved path stays within the allowed directory
  if (!fullPath.startsWith(allowedDir + path.sep) && fullPath !== allowedDir) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  try {
    const buffer = await readFile(fullPath);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": MIME_TYPES[ext],
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
