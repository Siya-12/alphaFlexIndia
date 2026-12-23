import nodemailer from "nodemailer";

function getSmtpTransporter() {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) {
    throw new Error(
      "Missing SMTP_USER or SMTP_PASS environment variables."
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
}

export async function sendOtpEmail(options: {
  to: string;
  otp: string;
  expiresInMinutes: number;
  purpose: "SIGNUP" | "SET_PASSWORD";
}) {
  const { to, otp, expiresInMinutes, purpose } = options;

  const from =
    process.env.EMAIL_FROM ||
    `Alpha Flex India <${process.env.SMTP_USER}>`;

  const subject =
    purpose === "SET_PASSWORD"
      ? "Your verification code to set your password – Alpha Flex India"
      : "Your verification code – Alpha Flex India";

  const intro =
    purpose === "SET_PASSWORD"
      ? "Use the code below to verify your Gmail address and create a password for your existing Alpha Flex India account."
      : "Use the code below to verify your Gmail address and finish creating your Alpha Flex India account.";

  const text = `${intro}\n\nYour 6-digit OTP: ${otp}\n\nThis code expires in ${expiresInMinutes} minutes. Do not share it with anyone.\n\nIf you did not request this code, you can safely ignore this email.`;

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0E1B4D; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; font-size: 20px; color: #0E1B4D;">Alpha Flex India</h2>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #374151;">${intro}</p>
      <div style="background: #F7F8FA; border: 1px solid #E5E7EB; border-radius: 10px; padding: 16px; text-align: center; margin: 0 0 20px;">
        <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0E1B4D;">${otp}</span>
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #6B7280;">This code expires in <strong>${expiresInMinutes} minutes</strong>. Never share it with anyone.</p>
      <p style="margin: 0; font-size: 12px; color: #97A0AC;">If you did not request this code, you can safely ignore this email.</p>
    </div>
  `;

  const transporter = getSmtpTransporter();

  await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
}
