"""A human-readable name for the computer this backend runs on.

Several computers can share one library while each keeps its downloaded files
locally, so every download records where it landed.
"""
import os
import platform
import socket
import subprocess
from functools import lru_cache

ENV_VAR = "AUTOSHAZAM_COMPUTER_NAME"


@lru_cache(maxsize=1)
def computer_name() -> str:
    override = os.environ.get(ENV_VAR, "").strip()
    if override:
        return override

    if platform.system() == "Darwin":
        # The name shown in System Settings > General > Sharing, e.g.
        # "Antoine's MacBook Pro", rather than a mangled .local hostname.
        try:
            result = subprocess.run(
                ["scutil", "--get", "ComputerName"],
                capture_output=True, text=True, timeout=2, check=True,
            )
            name = result.stdout.strip()
            if name:
                return name
        except (OSError, subprocess.SubprocessError):
            pass

    host = socket.gethostname().strip()
    return host.removesuffix(".local") or "Unknown computer"
