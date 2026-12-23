import { betterAuth } from "better-auth"
import { prismaAdapter } from "@better-auth/prisma-adapter"
import { nextCookies } from "better-auth/next-js"

import { prisma } from "@/lib/db"
import { getSiteUrl } from "@/lib/site"

const siteUrl = getSiteUrl()

export const auth = betterAuth({
  appName: "Freeflow",
  baseURL: process.env.BETTER_AUTH_URL || siteUrl,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [siteUrl],

  database: prismaAdapter(prisma, {
    provider: "postgresql",
    transaction: true,
  }),

  user: {
    additionalFields: {
      publicName: {
        type: "string",
        required: false,
      },
    },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
  },

  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },

  plugins: [nextCookies()],
})
