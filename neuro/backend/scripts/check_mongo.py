from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pymongo import MongoClient
from app.core.config import settings

try:
    client = MongoClient(settings.MONGO_URI, serverSelectionTimeoutMS=2000)
    print('connecting to', settings.MONGO_URI)
    print('server info:', client.server_info())
    print('databases:', client.list_database_names())
except Exception as e:
    print('mongo connection failed:', repr(e))
