"""Email service using SMTP for OTP delivery and notifications."""
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.core.config import settings

logger = logging.getLogger("neurovision.email")


class EmailConfigError(Exception):
    """Raised when SMTP is not configured."""


def _check_smtp_config():
    if not settings.SMTP_HOST or not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD:
        raise EmailConfigError(
            "SMTP is not configured. Set SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD, "
            "SMTP_FROM_EMAIL in your .env file to enable email delivery."
        )


def send_email(to_email: str, subject: str, html_body: str, text_body: str = "") -> None:
    """Send an email via SMTP. Raises EmailConfigError if SMTP is not configured."""
    _check_smtp_config()

    from_email = settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME
    msg = MIMEMultipart("alternative")
    msg["From"] = f"NeuroVision AI <{from_email}>"
    msg["To"] = to_email
    msg["Subject"] = subject

    if text_body:
        msg.attach(MIMEText(text_body, "plain"))
    msg.attach(MIMEText(html_body, "html"))

    try:
        if settings.SMTP_USE_TLS:
            server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15)
            server.ehlo()
            server.starttls()
        else:
            server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15)
        server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        server.sendmail(from_email, to_email, msg.as_string())
        server.quit()
        logger.info("Email sent to %s subject=%s", to_email, subject)
    except smtplib.SMTPException as exc:
        logger.error("Failed to send email to %s: %s", to_email, exc)
        raise RuntimeError(f"Failed to send email: {exc}") from exc


def send_otp_email(to_email: str, otp: str, purpose: str = "verification") -> None:
    """Send an OTP email for registration or password reset."""
    if purpose == "password_reset":
        subject = "NeuroVision AI – Password Reset OTP"
        html_body = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: #0F172A; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 24px;">NeuroVision AI</h1>
            <p style="color: #94a3b8; margin: 5px 0 0 0; font-size: 12px;">Medical Research Suite</p>
          </div>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-top: none; padding: 30px; border-radius: 0 0 8px 8px;">
            <h2 style="color: #1e293b; margin-top: 0;">Password Reset Request</h2>
            <p style="color: #475569;">You requested a password reset for your NeuroVision AI account.</p>
            <p style="color: #475569;">Your one-time password (OTP) is:</p>
            <div style="background: #1e293b; color: #f1f5f9; font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 20px; border-radius: 8px; margin: 20px 0; font-family: monospace;">
              {otp}
            </div>
            <p style="color: #64748b; font-size: 14px;">This OTP expires in {settings.OTP_EXPIRE_MINUTES} minutes. Do not share it with anyone.</p>
            <p style="color: #64748b; font-size: 14px;">If you did not request a password reset, please ignore this email.</p>
          </div>
        </div>
        """
    else:
        subject = "NeuroVision AI – Email Verification OTP"
        html_body = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: #0F172A; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 24px;">NeuroVision AI</h1>
            <p style="color: #94a3b8; margin: 5px 0 0 0; font-size: 12px;">Medical Research Suite</p>
          </div>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-top: none; padding: 30px; border-radius: 0 0 8px 8px;">
            <h2 style="color: #1e293b; margin-top: 0;">Verify Your Email Address</h2>
            <p style="color: #475569;">Thank you for registering with NeuroVision AI. Please verify your email address to complete your registration.</p>
            <p style="color: #475569;">Your one-time password (OTP) is:</p>
            <div style="background: #1e293b; color: #f1f5f9; font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 20px; border-radius: 8px; margin: 20px 0; font-family: monospace;">
              {otp}
            </div>
            <p style="color: #64748b; font-size: 14px;">This OTP expires in {settings.OTP_EXPIRE_MINUTES} minutes. Do not share it with anyone.</p>
            <p style="color: #64748b; font-size: 14px;">After verification, your account will be reviewed by our administrators before you can upload scans.</p>
          </div>
        </div>
        """

    text_body = f"Your NeuroVision AI OTP is: {otp}\nThis code expires in {settings.OTP_EXPIRE_MINUTES} minutes."
    send_email(to_email, subject, html_body, text_body)
