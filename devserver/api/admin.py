# --- BEGIN_HEADER ---
#
# admin.py - dual licensed source code file
# Copyright (C) 2025-2026  SCIENCE HPC Center at UCPH
#
# This file is part of MiGrid-UX.
#
# MiGrid-UX is free software: you can redistribute it and/or modify it under the
# terms of the GNU General Public License version 2 (LICENSES/LICENSE.GPLv2 or
# https://opensource.org/license/gpl-2.0) or any later version at your option.
# The MiGrid-UX files may NOT be copied, modified, or distributed except
# according to those terms.
#
# --- END_HEADER ---

"""
Development facing implementation of a admin API.
"""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from flask import Blueprint, request

import devserver.common as server_common
from devserver.common import (
    create_handler_response,
    extract_csrf_tokens_from_request,
    make_csrf_token,
    validate_csrf_token,
)
from migux.apps.admin import TEMPLATE_FOLDER, TEMPLATE_ROUTES

EXAMPLE_DATA = {
    "GET /accountreqs/table": server_common.import_example_data(
        "admin/account_requests.json"
    ),
    "GET /users/table": server_common.import_example_data("admin/users.json"),
}


blueprint = Blueprint("accountreqs", __name__, template_folder=TEMPLATE_FOLDER)


def _accountreqs_of_state(state: str) -> list[dict[str, Any]]:
    """Filters the example data for account requests of a given state."""
    return [
        entry
        for entry in EXAMPLE_DATA["GET /accountreqs/table"]
        if entry["__account_request_state__"] == state
    ]


def _accountreq_of_id(accreq_id: str) -> dict[str, Any] | None:
    return next(
        (
            item
            for item in EXAMPLE_DATA["GET /accountreqs/table"]
            if item["accreq_id"] == accreq_id
        ),
        None,
    )


@blueprint.get("/accountreqs/summary")
def accountreqs_summary():
    """
    Request handler: GET /accountreqs/summary
    """

    return {
        "summary": {
            "total": len(EXAMPLE_DATA["GET /accountreqs/table"]),
            "invalid_peer_contact": len(
                _accountreqs_of_state("invalid_peer_contact")
            ),
            "requested": len(_accountreqs_of_state("requested")),
            "pending": len(_accountreqs_of_state("pending")),
            "accepted": len(_accountreqs_of_state("accepted")),
        },
    }


@blueprint.get("/csrf_tokens")
def csrf_tokens():
    """
    Request handler: GET /csrf_tokens
    """
    template_route = TEMPLATE_ROUTES["GET /csrf_tokens"]
    req_csrf_tokens = extract_csrf_tokens_from_request(request)

    request_info = SimpleNamespace()
    # Generate tokens based on the operation requested
    return server_common.render_app_template(
        template_route, request_info=request_info, data=req_csrf_tokens
    )


@blueprint.get("/accountreqs/table")
def accountreqs_table():
    """
    Request handler: GET /accountreqs/table
    """

    template_route = TEMPLATE_ROUTES["GET /accountreqs/table"]

    query = request.values.get("query", "").lower()
    state = request.values.get("state")
    if state:
        example_data = _accountreqs_of_state(state)
    else:
        example_data = EXAMPLE_DATA["GET /accountreqs/table"]

    def matches_query(entry) -> bool:
        return any(query in str(val).lower() for val in entry.values())

    example_data = filter(matches_query, example_data)

    request_info = SimpleNamespace(
        args={
            "query": query,
            "state": state,
        },
    )
    return server_common.render_app_template(
        template_route, request_info=request_info, data=example_data
    )


@blueprint.get("/accountreqs/popup")
def accountreqs_view():
    """
    Request handler: GET /accountreqs/popup
    """
    template_route = TEMPLATE_ROUTES["GET /accountreqs/popup"]

    accreq_id = request.args.get("accreq_id")
    if accreq_id is None:
        return create_handler_response(
            422, error="No account request specified for viewing"
        )

    accreq = _accountreq_of_id(accreq_id)
    if accreq is None:
        return create_handler_response(404, error="Not found")

    return server_common.render_app_template(
        template_route, request_info=SimpleNamespace(), data=accreq
    )


@blueprint.post("/users/reset_twofactor_key")
def users_reset_twofactor_key():
    """
    Request handler: POST /users/reset_twofactor_key
    """
    payload = request.json
    expected_token = make_csrf_token("POST", "/admin/users/reset_twofactor_key")

    is_valid, error = validate_csrf_token(payload, expected_token)
    if not is_valid:
        return create_handler_response(403, error=error)

    user_dn = payload.get("user_dn", None)
    if not user_dn:
        return create_handler_response(422, error="Invalid distinguished name")

    return create_handler_response(200)


@blueprint.post("/accountreqs/reject")
def accountreqs_reject():
    """
    Request handler: POST /accountreqs/reject
    """
    payload = request.json
    expected_token = make_csrf_token("POST", "/admin/accountreqs/reject")

    is_valid, error = validate_csrf_token(payload, expected_token)
    if not is_valid:
        return create_handler_response(403, error=error)

    accreq_ids_to_reject = payload.get("accreq_ids", [])
    if not accreq_ids_to_reject:
        return create_handler_response(
            422, error="No account requests selected for rejecting"
        )

    errors: dict[str, str] = {}
    successes: list[str] = []
    for accreq_id in accreq_ids_to_reject:
        accreq = _accountreq_of_id(accreq_id)
        if accreq is None:
            errors[accreq_id] = "account request not found"
            continue

        successes.append(accreq_id)

    # remove from exampel data
    EXAMPLE_DATA["GET /accountreqs/table"] = [
        entry
        for entry in EXAMPLE_DATA["GET /accountreqs/table"]
        if entry["accreq_id"] not in successes
    ]

    return create_handler_response(
        400 if errors else 200,
        data={"successes": successes, "errors": errors},
    )


@blueprint.post("/accountreqs/forward")
def accountreqs_forward():
    """
    Request handler: POST /accountreqs/forward
    """
    payload = request.json
    expected_token = make_csrf_token("POST", "/admin/accountreqs/forward")

    is_valid, error = validate_csrf_token(payload, expected_token)
    if not is_valid:
        return create_handler_response(403, error=error)

    accreq_ids_to_forward = payload.get("accreq_ids", [])
    if not accreq_ids_to_forward:
        return create_handler_response(
            422, error="No account requests selected for forwarding"
        )

    errors: dict[str, str] = {}
    successes: list[str] = []
    for accreq_id in accreq_ids_to_forward:
        accreq = _accountreq_of_id(accreq_id)
        if accreq is None:
            errors[accreq_id] = "account request not found"
            continue

        if accreq["__account_request_state__"] != "requested":
            errors[accreq_id] = (
                "account request is in state {!r}, only 'requested' "
                "account requests can be forwarded".format(
                    accreq["__account_request_state__"]
                )
            )
            continue

        accreq["__account_request_state__"] = "pending"
        successes.append(accreq_id)

    return create_handler_response(
        400 if errors else 200,
        data={"forwarded": successes, "errors": errors},
    )


@blueprint.post("/accountreqs/create_user")
def accountreqs_create_user():
    """
    Request handler: POST /accountreqs/create_user
    """
    payload = request.json
    expected_token = make_csrf_token("POST", "/admin/accountreqs/create_user")

    is_valid, error = validate_csrf_token(payload, expected_token)
    if not is_valid:
        return create_handler_response(403, error=error)

    accreq_ids = payload.get("accreq_ids", [])
    if not accreq_ids:
        return create_handler_response(
            422, error="No account requests selected for user creation"
        )

    errors: dict[str, str] = {}
    successes: list[str] = []
    for accreq_id in accreq_ids:
        accreq = _accountreq_of_id(accreq_id)
        if accreq is None:
            errors[accreq_id] = "account request not found"
            continue

        if accreq["__account_request_state__"] != "accepted":
            errors[accreq_id] = (
                "account request is in state {!r}, only 'accepted' "
                "account requests can be forwarded".format(
                    accreq["__account_request_state__"]
                )
            )
            continue

        successes.append(accreq_id)

    # remove account request for created user
    EXAMPLE_DATA["GET /accountreqs/table"] = [
        accreq
        for accreq in EXAMPLE_DATA["GET /accountreqs/table"]
        if accreq["accreq_id"] not in successes
    ]

    return create_handler_response(
        400 if errors else 200,
        data={"forwarded": successes, "errors": errors},
    )


@blueprint.post("/accountreqs/fetch")
def accountreqs_fetch():
    """
    Request handler: POST /accountreqs/fetch
    """
    payload = request.json
    expected_token = make_csrf_token("POST", "/admin/accountreqs/fetch")

    is_valid, error = validate_csrf_token(payload, expected_token)
    if not is_valid:
        return create_handler_response(403, error=error)

    accreq_id = payload.get("accreq_id")
    if accreq_id is None:
        return create_handler_response(422, error="No account request selected")

    accreq = _accountreq_of_id(accreq_id)
    if accreq is None:
        return create_handler_response(404, error="Not found")

    return create_handler_response(200, data=accreq)


@blueprint.get("/users/table")
def users_table():
    """
    Request handler: GET /users/table
    """

    template_route = TEMPLATE_ROUTES["GET /users/table"]
    request_info = SimpleNamespace()

    try:
        offset = int(
            request.values.get("offset", "0"),
        )
    except ValueError:
        return create_handler_response(400, "invalid offset")

    try:
        limit = int(request.values.get("limit", "10"))
    except ValueError:
        return create_handler_response(400, "invalid limit")

    example_data = EXAMPLE_DATA["GET /users/table"][offset : offset + limit]

    return server_common.render_app_template(
        template_route, request_info=request_info, data=example_data
    )


@blueprint.get("/users/popup")
def users_view():
    """
    Request handler: GET /users/popup
    """
    template_route = TEMPLATE_ROUTES["GET /users/popup"]
    user_dn = request.args.get("user_dn")
    if user_dn is None:
        return create_handler_response(422, error="No user specified for popup")

    user = next(
        (
            item
            for item in EXAMPLE_DATA["GET /users/table"]
            if item["distinguished_name"] == user_dn
        ),
        None,
    )
    if user is None:
        return create_handler_response(404, error="Not found")

    return server_common.render_app_template(
        template_route, request_info=SimpleNamespace(), data=user
    )


@blueprint.get("/users/summary")
def users_summary():
    """
    Request handler: GET /users/summary
    """

    return {"summary": {"total": len(EXAMPLE_DATA["GET /users/table"])}}
