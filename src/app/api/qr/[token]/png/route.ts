import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicEnv } from "@/lib/env";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  // Verify authenticated admin before serving printable QR PNG download
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin" || !profile.is_active) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { token } = await context.params;
  const admin = createAdminClient();
  const { data: qr } = await admin
    .from("qr_codes")
    .select("token, locations(code)")
    .eq("token", token)
    .maybeSingle();

  if (!qr) {
    return NextResponse.json({ error: "QR token not found" }, { status: 404 });
  }

  const { appUrl } = getPublicEnv();
  const targetUrl = `${appUrl.replace(/\/$/, "")}/r/${qr.token}`;
  const pngBuffer = await QRCode.toBuffer(targetUrl, {
    type: "png",
    width: 512,
    margin: 2,
    color: {
      dark: "#101828",
      light: "#FFFFFF",
    },
  });

  const loc = Array.isArray(qr.locations) ? qr.locations[0] : qr.locations;
  const filename = `campusflow-qr-${(loc?.code ?? qr.token).replace(/[^A-Za-z0-9_-]/g, "_")}.png`;

  return new NextResponse(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
