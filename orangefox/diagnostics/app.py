# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import datetime as dt
import hmac
import json
import os
import re

from fastapi import FastAPI, Request, Response
from starlette.requests import ClientDisconnect
from vercel import blob

from collector import MAX_BYTES, RETENTION_DAYS, ROUTE, UUID, utc_day, valid

PREFIX = "reports/"
REPORT_PATH = re.compile(rf"{PREFIX}{UUID.pattern}/(\d{{4}}-\d{{2}}-\d{{2}})\.json")
app = FastAPI(
    docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False
)


def reply(status):
    return Response(status_code=status, headers={"Cache-Control": "no-store"})


@app.post(ROUTE)
async def receive_report(request: Request):
    if request.scope["query_string"]:
        return reply(404)
    if request.headers.getlist("content-type") != ["application/json"]:
        return reply(415)
    if request.headers.get("content-encoding"):
        return reply(415)

    body = bytearray()
    try:
        async for chunk in request.stream():
            if len(body) + len(chunk) > MAX_BYTES:
                return reply(413)
            body.extend(chunk)
        report = json.loads(body.decode("utf-8"))
    except (ClientDisconnect, ValueError, RecursionError):
        return reply(400)
    if not valid(report):
        return reply(400)

    pathname = f"{PREFIX}{report['installationId']}/{utc_day().isoformat()}.json"
    payload = json.dumps(report, separators=(",", ":")).encode("ascii") + b"\n"
    try:
        await blob.put_blob(
            pathname,
            payload,
            access="private",
            content_type="application/json",
            add_random_suffix=False,
            allow_overwrite=False,
            cache_control_max_age=60,
        )
    except blob.BlobError:
        try:
            await blob.head_blob(pathname)
        except blob.BlobError:
            return reply(503)
    return reply(204)


@app.get("/internal/prune")
async def prune_reports(request: Request):
    secret = os.environ.get("CRON_SECRET")
    authorization = request.headers.get("authorization", "").encode("utf-8")
    if not secret or not hmac.compare_digest(
        authorization, f"Bearer {secret}".encode("utf-8")
    ):
        return reply(401)

    oldest = utc_day() - dt.timedelta(days=RETENTION_DAYS - 1)
    expired = []
    try:
        async for item in blob.query_blobs(prefix=PREFIX):
            match = REPORT_PATH.fullmatch(item.pathname)
            if not match or match[1] >= oldest.isoformat():
                continue
            expired.append(item.pathname)
            if len(expired) == 1000:
                await blob.delete_blob(expired)
                expired.clear()
        if expired:
            await blob.delete_blob(expired)
    except blob.BlobError:
        return reply(503)
    return reply(204)
