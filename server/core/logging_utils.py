"""Central logging utilities.

Provides a singleton logger configured for structured (key=value) output.
Enable verbose debug logs with either:
  DEBUG_API=1                # simple toggle
  LOG_LEVEL=DEBUG|INFO|...    # explicit level
"""
from __future__ import annotations

import logging
import os
import sys
from typing import Optional

_LOGGER: Optional[logging.Logger] = None

LEVEL_MAP = {
    "CRITICAL": logging.CRITICAL,
    "ERROR": logging.ERROR,
    "WARN": logging.WARNING,
    "WARNING": logging.WARNING,
    "INFO": logging.INFO,
    "DEBUG": logging.DEBUG,
    "NOTSET": logging.NOTSET,
}


def _determine_level() -> int:
    if os.getenv("DEBUG_API", "").lower() in ("1", "true", "yes", "on"):
        return logging.DEBUG
    lvl = os.getenv("LOG_LEVEL", "INFO").upper()
    return LEVEL_MAP.get(lvl, logging.INFO)


def get_logger() -> logging.Logger:
    global _LOGGER
    if _LOGGER is not None:
        return _LOGGER
    logger = logging.getLogger("fraudcopilot")
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)

        class KVFormatter(logging.Formatter):
            def format(self, record: logging.LogRecord) -> str:
                base = f"{record.levelname} {record.name} msg=\"{record.getMessage()}\""
                extra_parts = []
                for k, v in getattr(record, "__dict__", {}).items():
                    if k.startswith("_"):
                        continue
                    if k in ("msg", "args", "levelno", "levelname", "name", "pathname", "filename", "module", "exc_info", "exc_text", "stack_info", "lineno", "funcName", "created", "msecs", "relativeCreated", "thread", "threadName", "processName", "process"):
                        continue
                    try:
                        extra_parts.append(f"{k}={v}")
                    except Exception:
                        continue
                if extra_parts:
                    base += " " + " ".join(sorted(extra_parts))
                if record.exc_info:
                    base += " exc_type=\"%s\"" % record.exc_info[0].__name__
                return base

        handler.setFormatter(KVFormatter())
        logger.addHandler(handler)
    logger.setLevel(_determine_level())
    _LOGGER = logger
    return logger


def debug(msg: str, **fields):
    get_logger().debug(msg, extra=fields)


def info(msg: str, **fields):
    get_logger().info(msg, extra=fields)


def warn(msg: str, **fields):  # noqa: D401
    get_logger().warning(msg, extra=fields)


def error(msg: str, **fields):
    get_logger().error(msg, extra=fields)


def exception(msg: str, **fields):
    get_logger().exception(msg, extra=fields)
