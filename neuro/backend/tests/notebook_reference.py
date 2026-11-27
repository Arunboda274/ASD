"""Loads the *original notebook code* as the reference implementation for equivalence tests.

Cell 9 (dataset) and Cell 16 (Grad-CAM) are parsed with ``ast`` and executed, so the tests compare
the backend against the code that actually trained/explained the model - not a re-typed copy.
"""
import ast
import json
import os

import numpy as np

NB_PATH = os.path.join(os.path.dirname(__file__), "reference",
                       "ABIDE_ResNet50_ASD_Classification_v11_with_h5_export.ipynb")


def _cell_source(marker: str) -> str:
    with open(NB_PATH, encoding="utf-8") as f:
        nb = json.load(f)
    for cell in nb["cells"]:
        if cell["cell_type"] == "code":
            src = "".join(cell["source"])
            if src.lstrip().startswith(marker):
                return src
    raise LookupError(marker)


def _exec_definitions(src: str, ns: dict) -> dict:
    """Execute only imports, function and class definitions of a cell (skip top-level side effects)."""
    tree = ast.parse(src)
    keep = [n for n in tree.body if isinstance(n, (ast.Import, ast.ImportFrom, ast.FunctionDef, ast.ClassDef))
            or (isinstance(n, ast.Assign) and all(isinstance(t, ast.Name) and t.id == "PLANE_NAMES" for t in n.targets))]
    exec(compile(ast.Module(body=keep, type_ignores=[]), NB_PATH, "exec"), ns)
    return ns


def load_notebook_reference() -> dict:
    ns = {"np": np, "IMG_SIZE": 128, "BATCH_SIZE": 8, "RANDOM_SEED": 42, "TRAIN_SAMPLES_PER_SUBJECT": 32,
          "EVAL_SAMPLES_PER_SUBJECT": 96, "Z_FRACTION_RANGE": (0.25, 0.75)}
    _exec_definitions(_cell_source("# Cell 9"), ns)
    _exec_definitions(_cell_source("# Cell 16"), ns)
    return ns
