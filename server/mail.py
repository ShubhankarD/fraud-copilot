from .config import settings
def send_password_reset_email(to_email: str, link: str):
    print(f"[MAIL] To: {to_email}\nReset link: {link}")
