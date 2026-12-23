import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { hashSecretValue } from "@/lib/auth/otp";
import {
  isGmailAddress,
  normalizeEmail,
  validatePassword,
} from "@/lib/auth/validation";

interface RegisterRequest {
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
  password: string;
  verificationToken: string;
}

export async function POST(request: Request) {
  try {
    // --------------------------------------------------
    // 1. Read request body
    // --------------------------------------------------

    const body: RegisterRequest = await request.json();

    const {
      firstName,
      lastName,
      email,
      phone,
      password,
      verificationToken,
    } = body;

    // --------------------------------------------------
    // 2. Basic validation
    // --------------------------------------------------

    if (!firstName || !email || !password) {
      return NextResponse.json(
        {
          success: false,
          message: "First name, email and password are required.",
        },
        { status: 400 }
      );
    }

    if (!verificationToken || typeof verificationToken !== "string") {
      return NextResponse.json(
        {
          success: false,
          message: "Gmail OTP verification is required before registering.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 3. Clean user input
    // --------------------------------------------------

    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName?.trim() || null;
    const cleanEmail = normalizeEmail(email);
    const cleanPhone = phone?.trim() || null;
    const cleanToken = verificationToken.trim();

    // --------------------------------------------------
    // 4. Validate first name
    // --------------------------------------------------

    if (cleanFirstName.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "First name must contain at least 2 characters.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 5. Validate Gmail address
    // --------------------------------------------------

    if (!isGmailAddress(cleanEmail)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide a valid Gmail address (@gmail.com).",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 6. Validate password (min 8 chars, letters + numbers)
    // --------------------------------------------------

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

    // --------------------------------------------------
    // 7. Verify OTP session token on server
    // --------------------------------------------------

    const now = new Date();
    const tokenHash = hashSecretValue(cleanToken);

    const otpRecord = await prisma.emailotp.findFirst({
      where: {
        email: cleanEmail,
        purpose: "SIGNUP",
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
            "OTP verification session is invalid or expired. Please verify a new OTP.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 8. Check whether user already exists
    // --------------------------------------------------

    const existingUser = await prisma.user.findUnique({
      where: {
        email: cleanEmail,
      },
    });

    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          message: "An account with this email already exists.",
        },
        { status: 409 }
      );
    }

    // --------------------------------------------------
    // 9. Hash password
    // --------------------------------------------------

    const hashedPassword = await hashPassword(password);

    // --------------------------------------------------
    // 10. Consume OTP token and create user atomically
    // --------------------------------------------------

    const txResult = await prisma.$transaction(async (tx) => {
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
        return null;
      }

      return tx.user.create({
        data: {
          id: crypto.randomUUID(),
          firstName: cleanFirstName,
          lastName: cleanLastName,
          email: cleanEmail,
          phone: cleanPhone,
          password: hashedPassword,
          updatedAt: now,
        },
      });
    });

    if (!txResult) {
      return NextResponse.json(
        {
          success: false,
          message:
            "This verification session has already been used. Please request a new OTP.",
        },
        { status: 409 }
      );
    }

    const user = txResult;

    // --------------------------------------------------
    // 11. Return safe user data
    // --------------------------------------------------

    return NextResponse.json(
      {
        success: true,
        message: "Account created successfully.",
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Registration error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Something went wrong while creating your account.",
      },
      { status: 500 }
    );
  }
}
