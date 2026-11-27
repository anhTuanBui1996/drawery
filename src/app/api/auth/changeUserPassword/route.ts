import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import adapter from "@/src/lib/mongodbAdapter";
import { ExtendedAdapterUser } from "@/src/types/data/ExtendedAdapterUser";
import { compare, hash } from "bcrypt";
import { getTranslations } from "next-intl/server";
import { authOptions } from "@/src/lib/nextauth";
import ChangePasswordDTO from "@/src/types/model/AuthenticationData";
import { routing } from "@/src/i18n/routing";

export async function POST(req: NextRequest) {
  const locale = req.headers.get("accept-language") || routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Profile" });
  try {
    const session = await getServerSession(authOptions);
    const { oldPassword, newPassword } =
      (await req.json()) as ChangePasswordDTO;
    const email = session?.user.email;
    if (!email) {
      return NextResponse.json({ error: t("invalidEmail") }, { status: 400 });
    }
    if (!process.env.APP_URL) {
      return NextResponse.json({ error: t("invalidAppUrl") }, { status: 400 });
    }

    const foundUser = (await adapter.getUserByEmail!(
      email,
    )) as ExtendedAdapterUser;

    if (!foundUser) {
      return NextResponse.json({ error: t("userNotFound") }, { status: 400 });
    } else {
      if (!foundUser.password) {
        return NextResponse.json({ error: t("userNotFound") }, { status: 400 });
      } else {
        if (!(await compare(oldPassword, foundUser.password))) {
          return NextResponse.json(
            { error: t("passwordIsIncorrect") },
            { status: 400 },
          );
        } else {
          const saltRounds = Number(process.env.SALT_ROUNDS) || 10;
          const hashed = await hash(newPassword, saltRounds);
          foundUser.password = hashed;
          const updatedUser = (await adapter.updateUser!(
            foundUser,
          )) as ExtendedAdapterUser;
          if (!updatedUser || updatedUser.password !== hashed) {
            return NextResponse.json(
              { error: t("cantChangePassword") },
              { status: 400 },
            );
          }
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("POST /api/auth/changeUserPassword error:", err);
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
