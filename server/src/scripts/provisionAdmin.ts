import "../env.js";
import { RoleCode } from "@prisma/client";
import { z } from "zod";
import { hashPassword } from "../lib/password.js";
import { prisma } from "../lib/prisma.js";

const MOBILE_REGEX = /^[6-9]\d{9}$/;

function parseArgValue(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : undefined;
}

const provisionSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Provide a valid admin email address.")
    .transform((e) => e.toLowerCase()),
  fullName: z.string().trim().min(2, "Admin full name must be at least 2 characters.").max(80),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((raw) => {
      if (!raw) return null;
      const digits = raw.replace(/[\s\-()]/g, "");
      if (digits.startsWith("+91") && digits.length === 13) return digits.slice(3);
      if (digits.startsWith("91") && digits.length === 12) return digits.slice(2);
      return digits;
    })
    .refine(
      (val) => val === null || MOBILE_REGEX.test(val),
      "If provided, phone must be a valid 10-digit Indian mobile number."
    ),
  password: z
    .string()
    .min(10, "Admin password must be at least 10 characters long.")
    .max(128)
    .refine(
      (val) => /[A-Za-z]/.test(val) && /\d/.test(val),
      "Admin password must include at least one letter and one number."
    ),
});

async function main() {
  const input = provisionSchema.parse({
    email: parseArgValue("email") ?? process.env.ADMIN_EMAIL,
    fullName: parseArgValue("name") ?? process.env.ADMIN_NAME ?? "Akshav Kitchen Owner",
    phone: parseArgValue("phone") ?? process.env.ADMIN_PHONE,
    password: parseArgValue("password") ?? process.env.ADMIN_PASSWORD,
  });

  const adminRole = await prisma.role.findUnique({
    where: { code: RoleCode.ADMIN },
  });

  if (!adminRole || !adminRole.isActive) {
    throw new Error(
      "Active ADMIN role was not found. Run 'npm --prefix server run db:seed' first."
    );
  }

  const passwordHash = await hashPassword(input.password);

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  const adminUser = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          roleId: adminRole.id,
          fullName: input.fullName,
          phone: input.phone,
          passwordHash,
          isBlocked: false,
          tokenVersion: { increment: 1 },
        },
        select: { id: true, email: true, fullName: true },
      })
    : await prisma.user.create({
        data: {
          roleId: adminRole.id,
          email: input.email,
          fullName: input.fullName,
          phone: input.phone,
          passwordHash,
          isBlocked: false,
        },
        select: { id: true, email: true, fullName: true },
      });

  console.log(
    `${existing ? "Updated" : "Provisioned"} ADMIN account: ${adminUser.fullName} <${adminUser.email}> (id: ${adminUser.id})`
  );
}

main()
  .catch((err) => {
    console.error("Admin provisioning failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
