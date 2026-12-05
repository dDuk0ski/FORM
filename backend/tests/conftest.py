import os
import sys
from pathlib import Path

# database.py needs these to import; the tests never reach a real Supabase.
os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_KEY", "test-anon-key")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")
os.environ.setdefault("RECOMPUTE_API_SECRET", "test-secret")

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
