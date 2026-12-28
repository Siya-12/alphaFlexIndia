import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendOtpEmail } from "@/lib/email";
import {
  isGmailAddress,
  isGoogleOAuthPlaceholder,
  normalizeEmail,
} from "@/lib/auth/validation";
import {
  OTP_EXPIRY_MINUTES,
  OTP_EXPIRY_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  generateOtp,
  getRemainingCooldownSeconds,
  hashSecretValue,
} from "@/lib/auth/otp";

export async function POST(request: Request) {
  let createdOtpId: string | null = null;

  try {
    const body = await request.json();
    const rawEmail = typeof body?.email === "string" ? body.email : "";
    const email = normalizeEmail(rawEmail);
    const isReset = body?.mode === "reset";

    if (!email || !isGmailAddress(email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid Gmail address (@gmail.com).",
        },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        isActive: true,
        password: true,
      },
    });

    if (existingUser && !existingUser.isActive) {
      return NextResponse.json(
        {
          success: false,
          message: "This account is inactive. Please contact support.",
        },
        { status: 403 }
      );
    }

    if (isReset && !existingUser) {
      return NextResponse.json(
        {
          success: false,
          message: "No account found with this email.",
        },
        { status: 404 }
      );
    }

    // Existing account with a real password -> normal login (unless resetting password)
    if (
      !isReset &&
      existingUser &&
      !isGoogleOAuthPlaceholder(existingUser.password)
    ) {
      return NextResponse.json(
        {
          success: true,
          status: "PASSWORD_REQUIRED",
          message: "Please enter your password to log in.",
        },
        { status: 200 }
      );
    }

    const purpose = existingUser ? "SET_PASSWORD" : "SIGNUP";
    const needsProfile = !existingUser;
    const now = new Date();

    // Enforce 60-second resend cooldown server-side
    const latestOtp = await prisma.emailotp.findFirst({
      where: { email },
      orderBy: { lastSentAt: "desc" },
      select: { lastSentAt: true },
    });

    if (latestOtp) {
      const retryAfterSeconds = getRemainingCooldownSeconds(
        latestOtp.lastSentAt,
        now
      );

      if (retryAfterSeconds > 0) {
        return NextResponse.json(
          {
            success: false,
            code: "COOLDOWN",
            retryAfterSeconds,
            message: `Please wait ${retryAfterSeconds}s before requesting a new OTP.`,
          },
          { status: 429 }
        );
      }
    }

    const otp = generateOtp();
    const otpHash = hashSecretValue(otp);
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_SECONDS * 1000);
    const newId = crypto.randomUUID();

    await prisma.emailotp.create({
      data: {
        id: newId,
        email,
        otpHash,
        purpose,
        attempts: 0,
        maxAttempts: OTP_MAX_ATTEMPTS,
        expiresAt,
        lastSentAt: now,
        updatedAt: now,
      },
    });

    createdOtpId = newId;

    await sendOtpEmail({
      to: email,
      otp,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      purpose,
    });

    // Invalidate older unconsumed OTPs only after the new email sends successfully
    await prisma.emailotp.updateMany({
      where: {
        email,
        id: { not: newId },
        consumedAt: null,
      },
      data: {
        consumedAt: now,
        updatedAt: now,
      },
    });

    createdOtpId = null;

    return NextResponse.json(
      {
        success: true,
        status: "OTP_SENT",
        purpose,
        needsProfile,
        expiresInSeconds: OTP_EXPIRY_SECONDS,
        resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        message:
          purpose === "SET_PASSWORD"
            ? "We sent a 6-digit OTP to your Gmail to set a password for your existing account."
            : "We sent a 6-digit OTP to your Gmail address.",
      },
      { status: 200 }
    );
  } catch (error) {
    // Do not lock the user into a cooldown if sending the email failed
    if (createdOtpId) {
      await prisma.emailotp
        .delete({ where: { id: createdOtpId } })
        .catch(() => {});
    }

    console.error("POST /api/auth/otp/send error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to send OTP email. Please try again later.",
      },
      { status: 500 }
    );
  }
}
