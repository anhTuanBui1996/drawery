import { routing } from "@/src/i18n/routing";
import client from "@/src/lib/mongodb";
import { authOptions } from "@/src/lib/nextauth";
import { ObjectId } from "mongodb";
import { getServerSession } from "next-auth";
import { getTranslations } from "next-intl/server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const locale = req.headers.get("accept-language") || routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Profile" });
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const db = client.db(process.env.MONGODB_AUTH_DB_NAME);
  const list = await db
    .collection("sessions")
    .find(
      { userId: new ObjectId(session.user.id), expires: { $gt: new Date() } },
      {
        projection: {
          _id: 0,
          sessionToken: 1,
          ip: 1,
          deviceLabel: 1,
          deviceType: 1,
          createdAt: 1,
          lastActiveAt: 1,
        },
      },
    )
    .sort({ lastActiveAt: -1 })
    .toArray();

  // Do not expose raw sessionToken as-is if you prefer: map it to an opaque id
  return NextResponse.json(
    list.map(({ sessionToken, ...rest }) => ({
      id: sessionToken,
      current: sessionToken === session.user.sid,
      ...rest,
    })),
  );
}
