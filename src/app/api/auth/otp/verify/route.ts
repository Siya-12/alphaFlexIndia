import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isGmailAddress, normalizeEmail } from "@/lib/auth/validation";
import {
  VERIFICATION_TOKEN_EXPIRY_MINUTES,
  generateVerificationToken,
  hashSecretValue,
  verifySecretHash,
} from "@/lib/auth/otp";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawEmail = typeof body?.email === "string" ? body.email : "";
    const rawOtp = typeof body?.otp === "string" ? body.otp : "";

    const email = normalizeEmail(rawEmail);
    const otp = rawOtp.trim();

    if (!email || !isGmailAddress(email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid Gmail address (@gmail.com).",
        },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid 6-digit OTP.",
        },
        { status: 400 }
      );
    }

    const now = new Date();

    const record = await prisma.emailotp.findFirst({
      where: {
        email,
        verifiedAt: null,
        consumedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!record) {
      return NextResponse.json(
        {
          success: false,
          message: "No active OTP found. Please request a new OTP.",
        },
        { status: 400 }
      );
    }

    if (record.expiresAt <= now) {
      return NextResponse.json(
        {
          success: false,
          code: "OTP_EXPIRED",
          message: "OTP has expired. Please request a new OTP.",
        },
        { status: 400 }
      );
    }

    if (record.attempts >= record.maxAttempts) {
      return NextResponse.json(
        {
          success: false,
          code: "MAX_ATTEMPTS",
          message:
            "Maximum verification attempts reached. Please request a new OTP.",
        },
        { status: 429 }
      );
    }

    const isValid = verifySecretHash(otp, record.otpHash);

    if (!isValid) {
      const updated = await prisma.emailotp.updateMany({
        where: {
          id: record.id,
          verifiedAt: null,
          consumedAt: null,
          attempts: { lt: record.maxAttempts },
        },
        data: {
          attempts: { increment: 1 },
          updatedAt: now,
        },
      });

      if (updated.count === 0) {
        return NextResponse.json(
          {
            success: false,
            code: "MAX_ATTEMPTS",
            message:
              "Maximum verification attempts reached. Please request a new OTP.",
          },
          { status: 429 }
        );
      }

      const attemptsUsed = record.attempts + 1;
      const attemptsRemaining = Math.max(0, record.maxAttempts - attemptsUsed);

      return NextResponse.json(
        {
          success: false,
          attemptsRemaining,
          message:
            attemptsRemaining > 0
              ? `Invalid OTP. ${attemptsRemaining} attempt${
                  attemptsRemaining === 1 ? "" : "s"
                } remaining.`
              : "Maximum verification attempts reached. Please request a new OTP.",
        },
        { status: attemptsRemaining > 0 ? 400 : 429 }
      );
    }

    const verificationToken = generateVerificationToken();
    const verificationTokenHash = hashSecretValue(verificationToken);
    const tokenExpiresAt = new Date(
      now.getTime() + VERIFICATION_TOKEN_EXPIRY_MINUTES * 60 * 1000
    );

    const verified = await prisma.emailotp.updateMany({
      where: {
        id: record.id,
        verifiedAt: null,
        consumedAt: null,
        attempts: { lt: record.maxAttempts },
      },
      data: {
        verifiedAt: now,
        verificationTokenHash,
        expiresAt: tokenExpiresAt,
        updatedAt: now,
      },
    });

    if (verified.count === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "OTP is no longer valid. Please request a new OTP.",
        },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    return NextResponse.json(
      {
        success: true,
        verificationToken,
        purpose: record.purpose,
        needsProfile: !existingUser,
        message: "OTP verified successfully.",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/auth/otp/verify error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to verify OTP. Please try again.",
      },
      { status: 500 }
    );
  }
}
