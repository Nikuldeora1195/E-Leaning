const nodemailer = require("nodemailer");

let customTransportOverride = null;

const setEmailTransportForTests = (senderFn) => {
  customTransportOverride = senderFn || null;
};

const isSmtpConfigured = () =>
  Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );

const createSmtpTransport = () =>
  nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

const sendEmail = async ({ to, subject, text, html }) => {
  const from = process.env.EMAIL_FROM || "no-reply@learnmax.local";

  if (customTransportOverride) {
    return customTransportOverride({ from, to, subject, text, html });
  }

  if (isSmtpConfigured()) {
    const transporter = createSmtpTransport();
    return transporter.sendMail({ from, to, subject, text, html });
  }

  // Never log tokens or sensitive email contents in production or tests.
  if (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test") {
    console.info(
      `[EmailService] SMTP is not configured; email "${subject}" was not dispatched.`
    );
  }

  return { delivered: false, reason: "smtp_not_configured" };
};

const sendPasswordResetEmail = async ({ to, name, resetUrl, expiresMinutes }) => {
  const safeName = name ? String(name).trim() : "there";
  const subject = "Reset your LearnMax password";
  const text = [
    `Hi ${safeName},`,
    "",
    "We received a request to reset your LearnMax password.",
    `Use this link within ${expiresMinutes} minutes to choose a new password:`,
    resetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; max-width: 520px; margin: 0 auto;">
      <h2 style="margin-bottom: 12px;">Reset your LearnMax password</h2>
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your LearnMax password. Click the button below within <strong>${expiresMinutes} minutes</strong> to choose a new password:</p>
      <p style="margin: 24px 0;">
        <a href="${resetUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: 600;">Reset Password</a>
      </p>
      <p style="font-size: 13px; color: #475569;">If the button doesn't work, copy and paste this link into your browser:<br />${resetUrl}</p>
      <p style="font-size: 12px; color: #64748b; margin-top: 24px;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
};

module.exports = {
  isSmtpConfigured,
  setEmailTransportForTests,
  sendEmail,
  sendPasswordResetEmail,
};
