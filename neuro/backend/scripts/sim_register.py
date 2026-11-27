from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import asyncio
from app.db.mongo import get_db
from app.core.security import hash_password

async def main():
    db = get_db()
    email = 'uday_test2@example.com'
    existing = await db.users.find_one({'email': email})
    print('existing user:', existing)
    user_doc = {
        'email': email,
        'name': 'udaytest',
        'password_hash': hash_password('Password123'),
        'created_at': __import__('datetime').datetime.utcnow()
    }
    try:
        res = await db.users.insert_one(user_doc)
        print('inserted id:', res.inserted_id)
    except Exception as e:
        print('insert failed:', type(e), e)

asyncio.run(main())
