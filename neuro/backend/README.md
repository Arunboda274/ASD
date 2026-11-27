# NeuroVision AI — Backend

See the top-level `README.md` for architecture, setup, API and limitations.

```bash
pip install -r requirements.txt
pip install -r requirements-neuroimaging.txt   # optional
cp .env.example .env
python scripts/verify_model.py
uvicorn app.main:app --reload
```
