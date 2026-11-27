#!/usr/bin/env python3
"""
NeuroVision AI – Create First Admin Account

Usage:
  python scripts/create_admin.py --email admin@hospital.com --password SecurePass123 --name "Dr. Admin"

Or set environment variables:
  ADMIN_EMAIL=admin@hospital.com ADMIN_PASSWORD=SecurePass123 python scripts/create_admin.py

Alternatively, set ADMIN_BOOTSTRAP_EMAIL, ADMIN_BOOTSTRAP_PASSWORD and ADMIN_BOOTSTRAP_NAME
in your .env file and POST to /auth/admin/bootstrap (once the backend is running).
"""
import argparse
import asyncio
import os
import sys

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


async def create_admin(email: str, password: str, name: str) -> None:
    from app.core.security import hash_password
    from app.db.mongo import get_db
    from app.db.schemas import utcnow

    db = get_db()

    # Check if admin already exists
    existing = await db.users.find_one({"email": email, "role": "admin"})
    if existing:
        print(f"[INFO] Admin account already exists: {email}")
        return

    # Validate password strength
    if len(password) < 8:
        print("[ERROR] Password must be at least 8 characters")
        sys.exit(1)

    admin_doc = {
        "email": email,
        "name": name,
        "password_hash": hash_password(password),
        "role": "admin",
        "is_active": True,
        "verification_status": "verified",
        "specialization": "Administrator",
        "phone": "",
        "medical_registration_number": "",
        "hospital_name": "",
        "hospital_address": "",
        "city": "",
        "state": "",
        "country": "",
        "years_of_experience": 0,
        "created_at": utcnow(),
        "updated_at": utcnow(),
    }

    result = await db.users.insert_one(admin_doc)
    print(f"[OK] Admin account created successfully!")
    print(f"     Email: {email}")
    print(f"     Name:  {name}")
    print(f"     ID:    {result.inserted_id}")
    print()
    print(f"You can now log in at the Admin Dashboard with these credentials.")


def main():
    parser = argparse.ArgumentParser(description="Create the first NeuroVision AI admin account")
    parser.add_argument("--email", default=os.environ.get("ADMIN_EMAIL", ""))
    parser.add_argument("--password", default=os.environ.get("ADMIN_PASSWORD", ""))
    parser.add_argument("--name", default=os.environ.get("ADMIN_NAME", "System Administrator"))
    args = parser.parse_args()

    if not args.email:
        args.email = input("Admin email: ").strip()
    if not args.password:
        import getpass
        args.password = getpass.getpass("Admin password (min 8 chars): ")
    if not args.name:
        args.name = input("Admin full name [System Administrator]: ").strip() or "System Administrator"

    if not args.email or not args.password:
        print("[ERROR] Email and password are required")
        sys.exit(1)

    asyncio.run(create_admin(args.email, args.password, args.name))


if __name__ == "__main__":
    main()
