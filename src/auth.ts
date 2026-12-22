import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { recordGoogleSignIn } from "@/lib/access-control";
import { consumeRateLimit } from "@/lib/rate-limit";
import { googleClientId, googleClientSecret } from "@/lib/owner";

const googleId = googleClientId();
const googleSecret = googleClientSecret();

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: {
    signIn: "/",
    error: "/",
  },
  providers:
    googleId && googleSecret
      ? [
          Google({
            clientId: googleId,
            clientSecret: googleSecret,
            authorization: { params: { scope: "openid email profile" } },
          }),
        ]
      : [],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return false;
      const email = typeof profile?.email === "string" ? profile.email : "";
      const verified = profile?.email_verified === true;
      const googleSub = typeof profile?.sub === "string" ? profile.sub : "";
      if (!email || !verified || !googleSub) return false;
      const allowed = await consumeRateLimit(`google-signin:${googleSub}`, 20, 15 * 60 * 1000);
      if (!allowed) return false;
      await recordGoogleSignIn({
        googleSub,
        email,
        emailVerified: verified,
        displayName: typeof profile?.name === "string" ? profile.name : email,
        image: typeof profile?.picture === "string" ? profile.picture : null,
      });
      return true;
    },
    async jwt({ token, profile, account }) {
      if (account?.provider === "google" && typeof profile?.sub === "string") {
        token.sub = `google:${profile.sub}`;
        token.email = typeof profile.email === "string" ? profile.email : token.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        const next = new URL(url);
        if (next.origin === baseUrl) return url;
      } catch {
        return baseUrl;
      }
      return baseUrl;
    },
  },
});
