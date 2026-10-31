import ipaddress
import logging
import os
import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException

log = logging.getLogger("email")
EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ["EMERGENT_EMAIL_KEY"]
EMAIL_FROM_NAME = os.environ["EMAIL_FROM_NAME"]
EMAIL_REPLY_TO = os.environ.get("EMAIL_REPLY_TO")
STATUS = {"paused": None}

_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} != real link host {real!r} (G3)")


async def send_email(*, to: str, subject: str, html: str):
    _assert_safe_email(subject, html)
    payload = {"to": [to], "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers={"X-Email-Key": EMAIL_KEY}, json=payload)
        resp.raise_for_status()
        STATUS["paused"] = None
        return resp.json().get("id")
    except httpx.HTTPStatusError as e:
        try:
            data = e.response.json()
        except ValueError:
            data = {}
        if data.get("code") in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
            STATUS["paused"] = f"{data.get('code')}: {data.get('message', '')}"[:250]
            log.warning("Email paused: %s", STATUS["paused"])
            raise HTTPException(503, "Email is temporarily unavailable. Please try again later.")
        log.error("Email send failed: %s %s", e.response.status_code, e.response.text[:300])
        raise HTTPException(502, "Failed to send email")
    except HTTPException:
        raise
    except Exception as e:
        log.error("Email send error: %s", e)
        raise HTTPException(500, "Failed to send email")


PURPOSE_TEXT = {
    "register": ("Verify your email", "Use this code to finish creating your account."),
    "reset": ("Reset your password", "Use this code to set a new password for your account."),
}


def otp_email(code: str, purpose: str):
    title, line = PURPOSE_TEXT[purpose]
    brand = escape(EMAIL_FROM_NAME)
    subject = f"{code} is your {EMAIL_FROM_NAME} verification code"
    html = (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0d1117;padding:24px 0">'
        '<tr><td align="center"><table role="presentation" width="440" cellpadding="0" cellspacing="0" '
        'style="background:#161b22;border:1px solid #30363d;border-radius:8px;font-family:Arial,sans-serif;color:#f0f6fc">'
        f'<tr><td style="padding:24px 28px 8px;font-size:22px;font-weight:bold;letter-spacing:1px">{brand.upper()}</td></tr>'
        f'<tr><td style="padding:8px 28px;font-size:16px;font-weight:bold">{escape(title)}</td></tr>'
        f'<tr><td style="padding:0 28px;font-size:14px;color:#8b949e">{escape(line)}</td></tr>'
        f'<tr><td style="padding:20px 28px"><div style="background:#0d1117;border:1px solid #e5b842;border-radius:6px;'
        f'padding:14px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:10px;color:#e5b842">{escape(code)}</div></td></tr>'
        '<tr><td style="padding:0 28px 8px;font-size:13px;color:#8b949e">This code expires in 10 minutes. '
        'If you did not request it, you can ignore this email.</td></tr>'
        f'<tr><td style="padding:16px 28px 24px;font-size:11px;color:#6e7681;border-top:1px solid #30363d">'
        f'Sent by {brand}. We never ask for your password by email. 18+ only. Play responsibly.</td></tr>'
        '</table></td></tr></table>'
    )
    return subject, html
