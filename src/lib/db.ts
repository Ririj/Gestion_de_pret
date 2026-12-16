import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const global_ = globalThis as unknown as { prisma?: PrismaClient };

export const db = global_.prisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
if (process.env.NODE_ENV !== "production") global_.prisma = db;

export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
