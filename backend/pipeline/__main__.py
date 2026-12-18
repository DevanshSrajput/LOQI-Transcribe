"""Allow `python -m backend.pipeline` CLI execution."""

from backend.pipeline.cli import main

if __name__ == "__main__":
    raise SystemExit(main())
