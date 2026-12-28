import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { hashSecretValue } from "@/lib/auth/otp";
import {
  isGmailAddress,
  isGoogleOAuthPlaceholder,
  normalizeEmail,
  validatePassword,
} from "@/lib/auth/validation";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const email = normalizeEmail(
      typeof body?.email === "string" ? body.email : ""
    );
    const verificationToken =
      typeof body?.verificationToken === "string"
        ? body.verificationToken.trim()
        : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const firstName =
      typeof body?.firstName === "string" ? body.firstName.trim() : "";
    const lastName =
      typeof body?.lastName === "string" ? body.lastName.trim() || null : null;
    const phone =
      typeof body?.phone === "string" ? body.phone.trim() || null : null;

    if (!email || !isGmailAddress(email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid Gmail address (@gmail.com).",
        },
        { status: 400 }
      );
    }

    if (!verificationToken) {
      return NextResponse.json(
        {
          success: false,
          message: "OTP verification is required before creating a password.",
        },
        { status: 400 }
      );
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      return NextResponse.json(
        {
          success: false,
          message: passwordCheck.message,
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const tokenHash = hashSecretValue(verificationToken);

    const otpRecord = await prisma.emailotp.findFirst({
      where: {
        email,
        verificationTokenHash: tokenHash,
        verifiedAt: { not: null },
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { verifiedAt: "desc" },
    });

    if (!otpRecord) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Verification session is invalid or expired. Please verify a new OTP.",
        },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        password: true,
        createdAt: true,
      },
    });

    if (existingUser) {
      if (!existingUser.isActive) {
        return NextResponse.json(
          {
            success: false,
            message: "This account is inactive. Please contact support.",
          },
          { status: 403 }
        );
      }

      if (
        !isGoogleOAuthPlaceholder(existingUser.password) &&
        otpRecord.purpose !== "SET_PASSWORD"
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Password is already set. Please log in with your password.",
          },
          { status: 409 }
        );
      }
    } else if (firstName.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "First name must contain at least 2 characters.",
        },
        { status: 400 }
      );
    }

    const hashedPassword = await hashPassword(password);

    const result = await prisma.$transaction(async (tx) => {
      // Atomically mark verification token as consumed so it cannot be reused
      const claimed = await tx.emailotp.updateMany({
        where: {
          id: otpRecord.id,
          consumedAt: null,
          verifiedAt: { not: null },
          expiresAt: { gt: now },
        },
        data: {
          consumedAt: now,
          updatedAt: now,
        },
      });

      if (claimed.count === 0) {
        return { conflict: true as const };
      }

      if (existingUser) {
        // Existing Google-login user: keep same id, orders, cart, and addresses
        const updatedUser = await tx.user.update({
          where: { id: existingUser.id },
          data: {
            password: hashedPassword,
            updatedAt: now,
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
        });

        return {
          conflict: false as const,
          migratedFromGoogle: true,
          user: updatedUser,
        };
      }

      const createdUser = await tx.user.create({
        data: {
          id: crypto.randomUUID(),
          firstName,
          lastName,
          email,
          phone,
          password: hashedPassword,
          updatedAt: now,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });

      return {
        conflict: false as const,
        migratedFromGoogle: false,
        user: createdUser,
      };
    });

    if (result.conflict) {
      return NextResponse.json(
        {
          success: false,
          message:
            "This verification session has already been used. Please request a new OTP.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        migratedFromGoogle: result.migratedFromGoogle,
        message: result.migratedFromGoogle
          ? "Password created for your existing account."
          : "Account created successfully.",
        user: result.user,
      },
      { status: result.migratedFromGoogle ? 200 : 201 }
    );
  } catch (error) {
    console.error("POST /api/auth/set-password error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Something went wrong while saving your password.",
      },
      { status: 500 }
    );
  }
}
