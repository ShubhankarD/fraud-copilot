
import json
import time
import asyncio
from typing import Iterable, AsyncIterable

async def sse_wrap(iterable):
    if hasattr(iterable, "__aiter__"):
        async for chunk in iterable:
            payload = json.dumps({"token": chunk})
            yield f"data: {payload}\n\n"
    else:
        for chunk in iterable:
            payload = json.dumps({"token": chunk})
            yield f"data: {payload}\n\n"
    yield "data: [DONE]\n\n"

def chunk_text(text: str, delay: float = 0.0):
    for tok in text.split():
        yield tok + " "
        if delay:
            time.sleep(delay)
