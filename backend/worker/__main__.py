"""Allow `python -m backend.worker` execution."""

import logging

from backend.worker.worker import run_worker_loop

if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    run_worker_loop()
