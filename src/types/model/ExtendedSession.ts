import { SessionClientInfo } from "@/src/lib/sessionClientInfo";
import { DefaultSession, DefaultUser } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      sid?: string;
      username?: string;
      emailVerified: Date | null;
    } & SessionClientInfo & {
        createdAt: Date;
        lastActiveAt: Date;
      } & DefaultSession["user"];
  }

  interface User extends DefaultUser {
    id: string;
    username?: string;
    emailVerified: Date | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    sid?: string;
    username?: string;
    emailVerified: Date | null;
    ip?: string;
    deviceDescription?: string;
    createdAt: Date;
    lastActiveAt: Date;
    userAgent: string | null;
    browser: string | null; // e.g. "Chrome 130"
    os: string | null; // e.g. "Windows 11"
    deviceType: "desktop" | "mobile" | "tablet";
    deviceLabel: string; // e.g. "Chrome on Windows 11"
  }
}

declare module "next-auth/adapters" {
  interface AdapterUser {
    id: string;
    sid?: string;
    username?: string;
    emailVerified: Date | null;
  }
}
